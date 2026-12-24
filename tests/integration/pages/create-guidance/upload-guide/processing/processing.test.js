import { constants as statusCodes } from 'node:http2'

import nock from 'nock'

import {
  initiateUploadResponse,
  uploadStatusResponse,
  rejectedFile
} from '../../../../../fixtures/cdp-uploader.js'
import { stagedDocumentResponse, processingResponse } from '../../../../../fixtures/guidance-api.js'

import { createServer } from '../../../../../../src/server/server.js'
import { loginAsDevUser } from '../../../../helpers/login.js'
import { mergeCookies } from '../../../../helpers/cookies.js'
import { errorSummaryOf, pageOf } from '../../../../helpers/page.js'
import { config } from '../../../../../../src/config/config.js'
import { completeScan, expectFreshUploadForm, mockUploadScanned } from '../../../../helpers/upload-journey.js'
import { UPLOAD_STEP_MESSAGES } from '../../../../../fixtures/messages.js'

const CDP_UPLOADER_URL = config.get('cdpUploader.baseUrl')
const GUIDANCE_API_URL = config.get('guidanceApi.baseUrl')
const PROCESSING_URL = '/create-guidance/upload-guide/processing'
const STATUS_URL = '/create-guidance/upload-guide/processing/status'

async function startMigration (server, cookie, uploadId = 'u-123') {
  nock(CDP_UPLOADER_URL)
    .post('/initiate')
    .reply(statusCodes.HTTP_STATUS_OK, initiateUploadResponse({ uploadId }))

  const get = await server.inject({
    method: 'GET',
    url: '/create-guidance/upload-guide',
    headers: { cookie }
  })

  expect(get.statusCode).toBe(statusCodes.HTTP_STATUS_OK)

  return { uploadId, cookie: mergeCookies(cookie, get.headers['set-cookie']) }
}

function rejectedStatus () {
  return uploadStatusResponse({
    uploadStatus: 'ready',
    numberOfRejectedFiles: 1,
    form: {
      file: rejectedFile({ errorMessage: 'The selected file contains a virus' })
    }
  })
}

describe('upload guide processing page', () => {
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

  describe(`GET ${PROCESSING_URL}`, () => {
    test('redirects to the upload form when no session upload exists', async () => {
      const cookie = await loginAsDevUser(server)

      const res = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie } })

      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(res.headers.location).toBe('/create-guidance/upload-guide')
    })

    test('redirects back to the upload form when the upload has not progressed beyond initiated', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'initiated' }))

      const res = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie } })

      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(res.headers.location).toBe('/create-guidance/upload-guide')
    })

    test('renders the scanning panel, with one cdp-uploader call, while the scan is pending', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      const scope = nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'pending' }))

      const res = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie } })

      const page = pageOf(res.payload)
      const progress = page.document.querySelector('[data-module="app-progress"]')
      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(page.getByRole('heading', { level: 1, name: 'Document upload' })).toBeInTheDocument()
      expect(page.getByRole('progressbar', { name: 'Scanning for viruses' })).toHaveAttribute('aria-valuenow', '50')
      expect(progress).toHaveAttribute('data-poll-url', STATUS_URL)
      // The bar's width comes from the nonced style, as the CSP allows no inline style.
      expect(page.document.querySelector('style[data-progress-style]')).toHaveTextContent('--progress-width: 50%')
      expect(page.document.querySelector('[style*="width"]')).not.toBeInTheDocument()
      expect(scope.isDone()).toBe(true)
      expect(nock.pendingMocks()).toEqual([])
    })

    test('has a link to check progress, and none to continue, while the scan is pending', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'pending' }))

      const res = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie } })

      const page = pageOf(res.payload)
      expect(page.getByRole('link', { name: 'check progress' })).toHaveAttribute('href', PROCESSING_URL)
      expect(page.queryByRole('link', { name: 'Continue to the guide\'s details' })).not.toBeInTheDocument()
      expect(page.document.querySelector('noscript')).not.toBeInTheDocument()
    })

    test('shows the parsing stage once scanning is clean, then the file as checked, with a link to continue, once parsing completes', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL)
        .get(`/status/${uploadId}`)
        .times(2)
        .reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({
          uploadStatus: 'ready'
        }))

      const first = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie } })

      expect(first.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(pageOf(first.payload).getByRole('progressbar', { name: 'Parsing document' })).toBeInTheDocument()

      nock(GUIDANCE_API_URL)
        .get('/guides/staging/file-1')
        .once()
        .reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({
          processing: processingResponse({ status: 'complete' })
        }))

      const second = await server.inject({
        method: 'GET',
        url: PROCESSING_URL,
        headers: { cookie: mergeCookies(cookie, first.headers['set-cookie']) }
      })

      const checked = pageOf(second.payload)
      expect(second.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(checked.getByRole('progressbar', { name: 'File scanned successfully' })).toHaveAttribute('aria-valuenow', '100')
      expect(checked.getByRole('link', { name: 'Continue to the guide\'s details' })).toHaveAttribute('href', '/create-guidance/upload-guide/new-or-update')
      expect(checked.queryByRole('link', { name: 'check progress' })).not.toBeInTheDocument()
      expect(nock.pendingMocks()).toEqual([])
    })

    test('shows cdp-uploader\'s reason and a way to try again when the file was rejected', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, rejectedStatus())

      const res = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie } })

      const page = pageOf(res.payload)
      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(errorSummaryOf(page).getByRole('heading', { name: 'There is a problem' })).toBeInTheDocument()
      expect(page.getByRole('alert')).toHaveTextContent('The selected file contains a virus')
      expect(page.getByRole('progressbar', { name: 'File rejected' })).toBeInTheDocument()
      expect(page.getByRole('button', { name: 'Upload your document again' })).toHaveAttribute('href', '/create-guidance/upload-guide')
      expect(page.queryByRole('link', { name: 'Start over' })).not.toBeInTheDocument()
      expect(page.document.title).toMatch(/^Error: Document upload/)
      expect(page.document.querySelector('meta[http-equiv="refresh"]')).not.toBeInTheDocument()
    })

    test('explains a validation failure, and retrying starts a genuinely fresh upload', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL)
        .get(`/status/${uploadId}`)
        .times(2)
        .reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({
          uploadStatus: 'ready'
        }))

      const first = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie } })

      expect(pageOf(first.payload).getByRole('progressbar', { name: 'Parsing document' })).toBeInTheDocument()

      nock(GUIDANCE_API_URL)
        .get('/guides/staging/file-1').reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({
          processing: processingResponse({ status: 'failed' }),
          parsingError: 'Not a Word document'
        }))

      const failedCookie = mergeCookies(cookie, first.headers['set-cookie'])
      const second = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie: failedCookie } })

      const failed = pageOf(second.payload)
      expect(second.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(failed.getByRole('alert')).toHaveTextContent(UPLOAD_STEP_MESSAGES.cannotOpen)
      expect(failed.getByRole('alert')).toHaveTextContent(UPLOAD_STEP_MESSAGES.cannotOpenDetail)
      expect(failed.getByRole('button', { name: 'Upload your document again' })).toBeInTheDocument()

      // cdp-uploader still reports this file as scanned clean - only the
      // guidance API knows it failed - so both have to be checked before the
      // retry link is allowed to reuse the same dead upload.
      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`)
        .reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({
          uploadStatus: 'ready'
        }))

      nock(GUIDANCE_API_URL)
        .get('/guides/staging/file-1').reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({
          processing: processingResponse({ status: 'failed' }),
          parsingError: 'Not a Word document'
        }))

      nock(CDP_UPLOADER_URL).post('/initiate').reply(statusCodes.HTTP_STATUS_OK, initiateUploadResponse({
        uploadId: 'u-fresh'
      }))

      const retryCookie = mergeCookies(failedCookie, second.headers['set-cookie'])
      const retry = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide',
        headers: { cookie: retryCookie }
      })

      const fresh = pageOf(retry.payload)
      expect(retry.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(fresh.getByLabelText('Upload a file').form).toHaveAttribute('action', '/upload-and-scan/u-fresh')
      expect(fresh.document.body).not.toHaveTextContent(UPLOAD_STEP_MESSAGES.cannotOpen)
      expect(nock.pendingMocks()).toEqual([])
    })

    test('offers a new upload when a file that failed parsing has expired', async () => {
      const scanned = await completeScan(server, await loginAsDevUser(server))

      mockUploadScanned()
      nock(GUIDANCE_API_URL)
        .get('/guides/staging/file-1')
        .reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({ processing: processingResponse({ status: 'failed' }) }))

      const failed = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie: scanned } })
      const cookie = mergeCookies(scanned, failed.headers['set-cookie'])

      mockUploadScanned()
      nock(GUIDANCE_API_URL)
        .get('/guides/staging/file-1')
        .times(2)
        .reply(statusCodes.HTTP_STATUS_NOT_FOUND)

      const expired = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie } })

      const page = pageOf(expired.payload)
      expect(page.getByRole('alert')).toHaveTextContent(UPLOAD_STEP_MESSAGES.notFound)
      expect(page.getByRole('button', { name: 'Upload your document again' })).toHaveAttribute('href', '/create-guidance/upload-guide')

      mockUploadScanned()
      await expectFreshUploadForm(server, cookie)
    })

    test('sends a submission with no file back to the upload form, not on to the guide\'s details', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'ready', form: {}, numberOfRejectedFiles: 0 }))

      const res = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie } })

      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(res.headers.location).toBe('/create-guidance/upload-guide')
    })

    test('explains when cdp-uploader no longer knows the upload', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_NOT_FOUND)

      const res = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie } })

      const page = pageOf(res.payload)
      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(page.getByRole('progressbar', { name: 'Upload not found' })).toBeInTheDocument()
      expect(page.getByRole('alert')).toHaveTextContent(UPLOAD_STEP_MESSAGES.notFound)
    })
  })

  describe(`GET ${STATUS_URL}`, () => {
    test('requires a signed-in user', async () => {
      const res = await server.inject({ method: 'GET', url: STATUS_URL })

      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(res.headers.location).toBe('/')
    })

    test('returns 400 when the session has no upload', async () => {
      const cookie = await loginAsDevUser(server)

      const res = await server.inject({ method: 'GET', url: STATUS_URL, headers: { cookie } })

      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_BAD_REQUEST)
    })

    test('returns JSON status for an in-progress upload', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'pending' }))

      const res = await server.inject({ method: 'GET', url: STATUS_URL, headers: { cookie } })

      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(JSON.parse(res.payload)).toEqual({
        percentage: 50,
        label: 'Scanning for viruses',
        message: null,
        detail: null,
        isComplete: false,
        isError: false,
        problemsUrl: null,
        uploadAgain: false
      })
    })

    test('reports parsing in progress once scanning completes, then complete once parsing does too - each on its own poll', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).once().reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'ready' }))

      const first = await server.inject({ method: 'GET', url: STATUS_URL, headers: { cookie } })

      expect(JSON.parse(first.payload)).toMatchObject({ isComplete: false, label: 'Parsing document' })

      nock(GUIDANCE_API_URL).get('/guides/staging/file-1').once().reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({ processing: processingResponse({ status: 'complete' }) }))

      const second = await server.inject({
        method: 'GET',
        url: STATUS_URL,
        headers: { cookie: mergeCookies(cookie, first.headers['set-cookie']) }
      })

      expect(JSON.parse(second.payload)).toMatchObject({ isComplete: true, percentage: 100 })

      const third = await server.inject({
        method: 'GET',
        url: STATUS_URL,
        headers: { cookie: mergeCookies(cookie, second.headers['set-cookie']) }
      })

      expect(JSON.parse(third.payload)).toMatchObject({ isComplete: true })
      expect(nock.pendingMocks()).toEqual([])
    })

    test('returns the error state and cdp-uploader\'s message when the file was rejected', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, rejectedStatus())

      const res = await server.inject({ method: 'GET', url: STATUS_URL, headers: { cookie } })

      expect(JSON.parse(res.payload)).toEqual({
        percentage: 50,
        label: 'File rejected',
        message: 'The selected file contains a virus',
        detail: null,
        isComplete: false,
        isError: true,
        problemsUrl: null,
        uploadAgain: true
      })
    })

    test('only ever reports the session\'s own upload - an id in the URL is ignored', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'pending' }))

      const res = await server.inject({ method: 'GET', url: `${STATUS_URL}?uploadId=someone-elses`, headers: { cookie } })

      expect(res.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(JSON.parse(res.payload).label).toBe('Scanning for viruses')
      expect(nock.pendingMocks()).toEqual([])
    })

    test('a rejected upload stays failed on reload, until the upload form is opened again, which starts a fresh upload', async () => {
      const first = await startMigration(server, await loginAsDevUser(server), 'u-rejected')

      nock(CDP_UPLOADER_URL).get('/status/u-rejected').reply(statusCodes.HTTP_STATUS_OK, rejectedStatus())

      const failed = await server.inject({ method: 'GET', url: STATUS_URL, headers: { cookie: first.cookie } })
      expect(JSON.parse(failed.payload).isError).toBe(true)

      const cookie = mergeCookies(first.cookie, failed.headers['set-cookie'])

      nock(CDP_UPLOADER_URL).get('/status/u-rejected').reply(statusCodes.HTTP_STATUS_OK, rejectedStatus())

      const reload = await server.inject({ method: 'GET', url: PROCESSING_URL, headers: { cookie } })

      const shown = pageOf(reload.payload)
      expect(reload.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(shown.getByRole('alert')).toHaveTextContent('The selected file contains a virus')

      // The link the failure shows goes to the upload form, which gives a
      // form for a fresh upload, not the spent one.
      nock(CDP_UPLOADER_URL).get('/status/u-rejected').reply(statusCodes.HTTP_STATUS_OK, rejectedStatus())
      nock(CDP_UPLOADER_URL).post('/initiate').reply(statusCodes.HTTP_STATUS_OK, initiateUploadResponse({ uploadId: 'u-fresh' }))

      const back = await server.inject({
        method: 'GET',
        url: shown.getByRole('button', { name: 'Upload your document again' }).getAttribute('href'),
        headers: { cookie }
      })

      const form = pageOf(back.payload).getByLabelText('Upload a file').form
      expect(back.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(form).toHaveAttribute('action', '/upload-and-scan/u-fresh')
      expect(nock.pendingMocks()).toEqual([])
    })
  })
})
