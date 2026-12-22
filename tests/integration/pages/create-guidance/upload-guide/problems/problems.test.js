import { constants as statusCodes } from 'node:http2'

import { within } from '@testing-library/dom'
import nock from 'nock'

import { uploadStatusResponse } from '../../../../../fixtures/cdp-uploader.js'
import { problemResponse, processingErrorResponse, stagedDocumentResponse, processingResponse } from '../../../../../fixtures/guidance-api.js'
import { FAILURE_MESSAGES, PROBLEM_MESSAGES, PROBLEMS_PAGE_MESSAGES } from '../../../../../fixtures/messages.js'

import { config } from '../../../../../../src/config/config.js'
import { createServer } from '../../../../../../src/server/server.js'
import { mergeCookies } from '../../../../helpers/cookies.js'
import { postWithCrumb } from '../../../../helpers/crumb.js'
import { loginAsDevUser } from '../../../../helpers/login.js'
import { pageOf, summaryValueOf } from '../../../../helpers/page.js'
import { completeParse, expectFreshUploadForm, mockReferenceData, startMigration } from '../../../../helpers/upload-journey.js'

const CDP_UPLOADER_URL = config.get('cdpUploader.baseUrl')
const GUIDANCE_API_URL = config.get('guidanceApi.baseUrl')
const PROCESSING_URL = '/create-guidance/upload-guide/processing'
const STATUS_URL = '/create-guidance/upload-guide/processing/status'
const PROBLEMS_URL = '/create-guidance/upload-guide/problems'
const UPLOAD_GUIDE_URL = '/create-guidance/upload-guide'
const UPLOAD_AGAIN_URL = '/create-guidance/start-over?returnUrl=%2Fcreate-guidance%2Fupload-guide%2Fproblems'

const PICTURES = [
  problemResponse({
    locations: [
      { sectionNumber: '4.2', sectionHeading: 'How to claim', excerpt: null, count: 1 },
      { sectionNumber: '3.1', sectionHeading: 'Who can apply', excerpt: null, count: 2 }
    ],
    details: { format: 'emf', count: 3 }
  }),
  problemResponse({
    locations: [
      { sectionNumber: '3.1', sectionHeading: 'Who can apply', excerpt: null, count: 1 },
      { sectionNumber: '5', sectionHeading: 'Records you must keep', excerpt: null, count: 1 }
    ],
    details: { format: 'wmf', count: 2 }
  })
]

async function scannedUpload (server) {
  const cookie = await startMigration(server, await loginAsDevUser(server))

  nock(CDP_UPLOADER_URL)
    .get('/status/u-check')
    .reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'ready' }))

  const scanned = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie } })

  return mergeCookies(cookie, scanned.headers['set-cookie'])
}

function parseFailedWith (problems, times = 1) {
  nock(GUIDANCE_API_URL)
    .get('/guides/staging/file-1')
    .times(times)
    .reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({
      processing: processingResponse({
        status: 'failed',
        error: processingErrorResponse({ code: 'unsupported_content', problems })
      })
    }))
}

function saveFailedWith (problems) {
  nock(GUIDANCE_API_URL)
    .get('/guides/staging/file-1')
    .reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({
      processing: processingResponse({
        stage: 'save',
        status: 'failed',
        error: processingErrorResponse({ code: 'unsupported_content', problems })
      })
    }))
}

describe('upload guide problems page', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
    nock.disableNetConnect()
  })

  afterAll(async () => {
    nock.enableNetConnect()
    await server?.stop({ timeout: 0 })
  })

  afterEach(() => {
    nock.cleanAll()
  })

  test('redirects to the upload form with no upload', async () => {
    const cookie = await loginAsDevUser(server)

    const res = await server.inject({ method: 'GET', url: PROBLEMS_URL, headers: { cookie } })

    expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
    expect(res.headers.location).toBe('/create-guidance/upload-guide')
  })

  test.each([
    '/create-guidance/upload-guide/new-or-update',
    '/create-guidance/upload-guide/metadata',
    '/create-guidance/upload-guide/metadata/purpose',
    '/create-guidance/upload-guide/metadata/check-answers'
  ])('%s goes to an unvisited processing page', async (url) => {
    const cookie = await startMigration(server, await loginAsDevUser(server))

    const res = await server.inject({ method: 'GET', url, headers: { cookie } })

    expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
    expect(res.headers.location).toBe(PROCESSING_URL)
  })

  describe('when the parse failed on pictures', () => {
    let cookie

    beforeEach(async () => {
      cookie = await scannedUpload(server)
    })

    test('the processing page links to it, and stays', async () => {
      nock(CDP_UPLOADER_URL).get('/status/u-check').reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'ready' }))
      parseFailedWith(PICTURES)

      const res = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie } })

      const page = pageOf(res.payload)
      const alert = page.getByRole('alert')
      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(alert).toHaveTextContent(FAILURE_MESSAGES.unsupported)
      expect(page.getByRole('link', { name: 'See what stopped the conversion' })).toHaveAttribute('href', PROBLEMS_URL)
      expect(within(alert).queryByRole('link')).not.toBeInTheDocument()
    })

    test('the status names it for the page to link to', async () => {
      parseFailedWith(PICTURES)

      const res = await server.inject({ method: 'GET', url: STATUS_URL, headers: { cookie } })

      expect(JSON.parse(res.payload)).toMatchObject({ isError: true, problemsUrl: PROBLEMS_URL })
    })

    test('says what stopped the upload', async () => {
      parseFailedWith(PICTURES)

      const res = await server.inject({ method: 'GET', url: PROBLEMS_URL, headers: { cookie } })

      const page = pageOf(res.payload)
      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(page.document.title).toMatch(/^Error: Your guide could not be uploaded/)
      expect(page.getByRole('heading', { level: 1, name: PROBLEMS_PAGE_MESSAGES.heading })).toBeInTheDocument()
      expect(page.getByText(PROBLEM_MESSAGES.pictureSummary)).toBeInTheDocument()
    })

    test('shows one card for every picture', async () => {
      parseFailedWith(PICTURES)

      const res = await server.inject({ method: 'GET', url: PROBLEMS_URL, headers: { cookie } })

      const page = pageOf(res.payload)
      const card = page.getByRole('region', { name: PROBLEM_MESSAGES.pictureHeading })
      const places = within(summaryValueOf(page, 'Where to look')).getAllByRole('listitem').map((item) => item.textContent.trim())
      expect(page.getAllByRole('region')).toHaveLength(1)
      expect(within(card).getByRole('heading', { level: 2 })).toHaveTextContent(PROBLEM_MESSAGES.pictureHeading)
      expect(places).toEqual([
        '3 pictures in section 3.1, ‘Who can apply’',
        '1 picture in section 4.2, ‘How to claim’',
        '1 picture in section 5, ‘Records you must keep’'
      ])
      expect(summaryValueOf(page, 'Where to look')).toHaveTextContent(PROBLEM_MESSAGES.pictureLookFor)
      expect(card).not.toHaveTextContent(/\.emf|\.wmf/)
    })

    test('numbers the steps to fix', async () => {
      parseFailedWith(PICTURES)

      const res = await server.inject({ method: 'GET', url: PROBLEMS_URL, headers: { cookie } })

      const fix = summaryValueOf(pageOf(res.payload), 'How to fix it')
      const steps = within(fix).getAllByRole('listitem').map((item) => item.textContent.trim())
      expect(fix).toHaveTextContent(PROBLEM_MESSAGES.pictureFixIntro)
      expect(steps).toEqual(PROBLEM_MESSAGES.pictureSteps)
      expect(within(fix).getByText('Paste Special', { selector: 'strong' })).toBeInTheDocument()
      expect(fix).toHaveTextContent(PROBLEM_MESSAGES.pictureUploadAgain)
      expect(fix).toHaveTextContent(PROBLEM_MESSAGES.pictureOthersMany)
    })

    test('offers to upload again', async () => {
      parseFailedWith(PICTURES)

      const res = await server.inject({ method: 'GET', url: PROBLEMS_URL, headers: { cookie } })

      const page = pageOf(res.payload)
      expect(page.getByRole('button', { name: PROBLEMS_PAGE_MESSAGES.uploadAgain })).toHaveAttribute('href', UPLOAD_AGAIN_URL)
      expect(page.getByText(PROBLEMS_PAGE_MESSAGES.help)).toBeInTheDocument()
      expect(page.document.body).not.toHaveTextContent(/\.emf|\.wmf/)
      expect(page.queryByRole('link', { name: 'Start over' })).not.toBeInTheDocument()
    })

    test('uploading again shows a new form', async () => {
      const res = await server.inject({ method: 'GET', url: UPLOAD_AGAIN_URL, headers: { cookie } })

      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(res.headers.location).toBe(UPLOAD_GUIDE_URL)
      await expectFreshUploadForm(server, mergeCookies(cookie, res.headers['set-cookie']))
    })

    test.each([
      ['GET', '/create-guidance/upload-guide/new-or-update'],
      ['GET', '/create-guidance/upload-guide/metadata'],
      ['GET', '/create-guidance/upload-guide/metadata/purpose'],
      ['GET', '/create-guidance/upload-guide/metadata/check-answers']
    ])('%s %s goes back to the processing page', async (method, url) => {
      parseFailedWith(PICTURES)

      const res = await server.inject({ method, url, headers: { cookie } })

      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(res.headers.location).toBe(PROCESSING_URL)
    })
  })

  describe('when the save failed on pictures', () => {
    let cookie

    beforeEach(async () => {
      cookie = await completeParse(server, await loginAsDevUser(server))
    })

    test('shows the card and offers to upload again', async () => {
      saveFailedWith(PICTURES)

      const res = await server.inject({ method: 'GET', url: PROBLEMS_URL, headers: { cookie } })

      const page = pageOf(res.payload)
      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(page.getByRole('region', { name: PROBLEM_MESSAGES.pictureHeading })).toBeInTheDocument()
      expect(page.getByRole('button', { name: PROBLEMS_PAGE_MESSAGES.uploadAgain })).toHaveAttribute('href', UPLOAD_AGAIN_URL)
    })

    test('uploading again asks first', async () => {
      mockReferenceData()
      saveFailedWith(PICTURES)

      const res = await server.inject({ method: 'GET', url: UPLOAD_AGAIN_URL, headers: { cookie } })

      const page = pageOf(res.payload)
      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(page.getByRole('heading', { level: 1, name: 'Are you sure you want to start over?' })).toBeInTheDocument()
      expect(page.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', PROBLEMS_URL)
    })

    test('confirming shows a new form', async () => {
      const res = await postWithCrumb(server, { url: UPLOAD_AGAIN_URL, headers: { cookie } })

      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(res.headers.location).toBe(UPLOAD_GUIDE_URL)
      await expectFreshUploadForm(server, mergeCookies(cookie, res.headers['set-cookie']))
    })
  })

  test('goes back to the processing page with nothing to describe', async () => {
    const cookie = await scannedUpload(server)
    parseFailedWith([problemResponse({ code: 'something_new' })])

    const res = await server.inject({ method: 'GET', url: PROBLEMS_URL, headers: { cookie } })

    expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
    expect(res.headers.location).toBe(PROCESSING_URL)
  })
})
