import { constants as statusCodes } from 'node:http2'
import nock from 'nock'
import { createServer } from '../../../../../../src/server/server.js'
import { crumbOf, crumbsOf, postWithCrumb } from '../../../../helpers/crumb.js'
import { loginAsDevUser } from '../../../../helpers/login.js'
import { mergeCookies } from '../../../../helpers/cookies.js'
import { errorSummaryOf, pageOf, summaryValueOf } from '../../../../helpers/page.js'
import { config } from '../../../../../../src/config/config.js'
import { checkedSourceLinkResponse, schemesResponse, stagedDocumentResponse, processingResponse } from '../../../../../fixtures/guidance-api.js'
import { initiateUploadResponse, uploadStatusResponse } from '../../../../../fixtures/cdp-uploader.js'
import { METADATA_MESSAGES } from '../../../../../fixtures/messages.js'

const GUIDANCE_API_BASE_URL = config.get('guidanceApi.baseUrl')
const CDP_UPLOADER_URL = config.get('cdpUploader.baseUrl')
const PROCESSING_URL = '/create-guidance/upload-guide/processing'

function mockSchemes () {
  nock(GUIDANCE_API_BASE_URL).get('/reference/schemes').reply(statusCodes.HTTP_STATUS_OK, schemesResponse())
}

/**
 * Put an active upload in session, as the metadata routes require one, by
 * driving the real upload-initiation flow rather than poking session state
 * directly.
 */
async function startMigration (server, cookie, uploadId = 'u-metadata') {
  nock(CDP_UPLOADER_URL)
    .post('/initiate')
    .reply(statusCodes.HTTP_STATUS_OK, initiateUploadResponse({ uploadId }))

  const get = await server.inject({
    method: 'GET',
    url: '/create-guidance/upload-guide',
    headers: { cookie }
  })

  expect(get.statusCode).toBe(statusCodes.HTTP_STATUS_OK)

  return mergeCookies(cookie, get.headers['set-cookie'])
}

/**
 * Drive a migration all the way to a captured fileId (scan clean, parse
 * complete), by following the same real processing flow that a
 * browser polling the processing page would - so the metadata page's own
 * draft fetch has a fileId to look up.
 */
async function completeParse (server, cookie, uploadId = 'u-metadata') {
  let sessionCookie = await startMigration(server, cookie, uploadId)

  nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).times(2).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'ready' }))

  const first = await server.inject({
    method: 'GET',
    url: PROCESSING_URL,
    headers: { cookie: sessionCookie }
  })

  expect(first.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
  sessionCookie = mergeCookies(sessionCookie, first.headers['set-cookie'])

  nock(GUIDANCE_API_BASE_URL).get('/guides/staging/file-1').once().reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({ processing: processingResponse({ status: 'complete' }) }))

  const second = await server.inject({
    method: 'GET',
    url: PROCESSING_URL,
    headers: { cookie: sessionCookie }
  })

  // The page now says the file is checked, and the journey goes on from there.
  expect(second.statusCode).toBe(statusCodes.HTTP_STATUS_OK)

  return mergeCookies(sessionCookie, second.headers['set-cookie'])
}

describe('#metadataController Integration', () => {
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
    vi.restoreAllMocks()
  })

  describe('When logged in as a dev user', () => {
    test('GET /create-guidance/upload-guide/metadata redirects to /create-guidance/upload-guide if no session upload', async () => {
      const cookie = await loginAsDevUser(server)

      const response = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide/metadata',
        headers: { cookie }
      })

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(response.headers.location).toBe('/create-guidance/upload-guide')
    })

    test('POST /create-guidance/upload-guide/metadata re-renders 400 with errors for empty title or scheme', async () => {
      const cookie = await loginAsDevUser(server)

      // one call to build the validation schema, one to re-render the form on failure
      mockSchemes()
      mockSchemes()

      const response = await postWithCrumb(server, {
        url: '/create-guidance/upload-guide/metadata',
        payload: { guideTitle: '', scheme: '' },
        headers: { cookie }
      })

      const errors = errorSummaryOf(pageOf(response.payload))
      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_BAD_REQUEST)
      expect(errors.getByRole('heading', { name: 'There is a problem' })).toBeInTheDocument()
      expect(errors.getByRole('link', { name: METADATA_MESSAGES.titleRequired })).toBeInTheDocument()
    })

    test('POST /create-guidance/upload-guide/metadata says "Error: " first in the page title, and not in the heading, when the details have errors', async () => {
      const cookie = await loginAsDevUser(server)
      // one call to build the validation schema, one to re-render the form on failure
      mockSchemes()
      mockSchemes()

      const response = await postWithCrumb(server, {
        url: '/create-guidance/upload-guide/metadata',
        payload: { guideTitle: '', scheme: '' },
        headers: { cookie }
      })

      const page = pageOf(response.payload)
      expect(page.document.title).toBe('Error: The guide\'s details | RPA Guidance Hub')
      expect(page.getByRole('heading', { level: 1, name: 'The guide\'s details' })).toBeInTheDocument()
    })

    test('POST /create-guidance/upload-guide/metadata normalizes "none" out and redirects when submitted alongside another scheme', async () => {
      const devCookie = await loginAsDevUser(server)
      const cookie = await completeParse(server, devCookie)

      mockSchemes()

      const response = await postWithCrumb(server, {
        url: '/create-guidance/upload-guide/metadata',
        payload: { guideTitle: 'A valid title', versionNumber: '1.0', schemes: ['not-scheme-specific', 'sustainable-farming-incentive-sfi'] },
        headers: { cookie }
      })

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(response.headers.location).toBe('/create-guidance/upload-guide/metadata/purpose')
    })

    test('GET /create-guidance/upload-guide/metadata loads the staged document title and last modified date once parsing has captured a fileId, and asks for the version number without filling it in', async () => {
      const devCookie = await loginAsDevUser(server)
      const cookie = await completeParse(server, devCookie)

      mockSchemes()
      nock(GUIDANCE_API_BASE_URL).get('/guides/staging/file-1').once().reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({
        processing: processingResponse({ status: 'complete' }),
        title: 'Parsed Document Title',
        version: '2.0',
        lastModified: '2026-05-10T12:00:00.000Z'
      }))

      const response = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide/metadata',
        headers: { cookie }
      })

      const page = pageOf(response.payload)
      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(page.getByLabelText('Guidance title')).toHaveValue('Parsed Document Title')
      expect(summaryValueOf(page, 'Last modified date')).toHaveTextContent('10 May 2026')
      expect(page.getByLabelText('Version number')).toHaveAttribute('name', 'versionNumber')
      expect(page.getByLabelText('Version number')).not.toHaveValue()
      expect(page.document.querySelector('main')).not.toHaveTextContent('2.0')
    })

    test.each([
      ['', METADATA_MESSAGES.versionNumberRequired],
      ['1', METADATA_MESSAGES.versionNumberFormat]
    ])('POST /create-guidance/upload-guide/metadata re-renders 400 for the version number %j, keeping what was entered', async (versionNumber, message) => {
      const cookie = await loginAsDevUser(server)

      // one call to build the validation schema, one to re-render the form on failure
      mockSchemes()
      mockSchemes()

      const response = await postWithCrumb(server, {
        url: '/create-guidance/upload-guide/metadata',
        payload: { guideTitle: 'A valid title', versionNumber, schemes: ['sustainable-farming-incentive-sfi'] },
        headers: { cookie }
      })

      const page = pageOf(response.payload)
      const field = page.getByLabelText('Version number')
      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_BAD_REQUEST)
      expect(errorSummaryOf(page).getByRole('link', { name: message })).toHaveAttribute('href', '#version-number')
      expect(field).toHaveAccessibleDescription(`For example, 1.0 Error: ${message}`)
      expect(field).toHaveAttribute('value', versionNumber)
    })

    test('GET sends the CSRF token', async () => {
      const cookie = await completeParse(server, await loginAsDevUser(server))
      mockSchemes()
      nock(GUIDANCE_API_BASE_URL).get('/guides/staging/file-1').once().reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({ processing: processingResponse({ status: 'complete' }) }))

      const { payload } = await server.inject({ method: 'GET', url: '/create-guidance/upload-guide/metadata', headers: { cookie } })

      expect(crumbsOf(pageOf(payload).document)).toEqual(new Set([crumbOf(cookie)]))
    })

    test('GET /create-guidance/upload-guide/metadata asks for the SharePoint link of the document, saying how to get it', async () => {
      const devCookie = await loginAsDevUser(server)
      const cookie = await completeParse(server, devCookie)
      mockSchemes()
      nock(GUIDANCE_API_BASE_URL).get('/guides/staging/file-1').reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({ processing: processingResponse({ status: 'complete' }) }))

      const response = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide/metadata',
        headers: { cookie }
      })

      const field = pageOf(response.payload).getByLabelText('SharePoint link to the document (optional)')
      expect(field).toHaveAttribute('name', 'sourceLink')
      expect(field).toHaveAccessibleDescription('In SharePoint, select the document, then select Copy link.')
    })

    test.each([
      ['not-sharepoint', 'https://www.gov.uk/claims', METADATA_MESSAGES.sourceLinkNotSharepoint],
      ['not-a-word-document', 'https://example.sharepoint.com/:f:/r/teams/Team1234/Claims', METADATA_MESSAGES.sourceLinkNotAWordDocument]
    ])('POST /create-guidance/upload-guide/metadata re-renders 400 for a source link the hub refuses as %s, saying why and how to get the right one', async (refusal, sourceLink, message) => {
      const cookie = await loginAsDevUser(server)
      mockSchemes()
      mockSchemes()
      nock(GUIDANCE_API_BASE_URL)
        .post('/guides/source-link-checks', { link: sourceLink })
        .reply(statusCodes.HTTP_STATUS_OK, checkedSourceLinkResponse({ canonicalLink: null, refusal }))

      const response = await postWithCrumb(server, {
        url: '/create-guidance/upload-guide/metadata',
        payload: { guideTitle: 'A valid title', versionNumber: '1.0', schemes: ['sustainable-farming-incentive-sfi'], sourceLink },
        headers: { cookie }
      })

      const page = pageOf(response.payload)
      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_BAD_REQUEST)
      expect(errorSummaryOf(page).getByRole('link', { name: message })).toHaveAttribute('href', '#source-link')
      expect(page.getByLabelText('SharePoint link to the document (optional)')).toHaveAttribute('value', sourceLink)
    })

    test('POST /create-guidance/upload-guide/metadata goes on with a source link the hub takes, keeping it as given', async () => {
      const devCookie = await loginAsDevUser(server)
      const cookie = await completeParse(server, devCookie)
      const sourceLink = 'https://example.sharepoint.com/:w:/r/teams/Team1234/Claims/Claims%20guide.docx?web=1'
      mockSchemes()
      const check = nock(GUIDANCE_API_BASE_URL)
        .post('/guides/source-link-checks', { link: sourceLink })
        .reply(statusCodes.HTTP_STATUS_OK, checkedSourceLinkResponse())

      const response = await postWithCrumb(server, {
        url: '/create-guidance/upload-guide/metadata',
        payload: { guideTitle: 'A valid title', versionNumber: '1.0', schemes: ['sustainable-farming-incentive-sfi'], sourceLink },
        headers: { cookie }
      })

      expect(check.isDone()).toBe(true)
      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(response.headers.location).toBe('/create-guidance/upload-guide/metadata/purpose')

      mockSchemes()
      nock(GUIDANCE_API_BASE_URL).get('/guides/staging/file-1').reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({ processing: processingResponse({ status: 'complete' }) }))

      const again = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide/metadata',
        headers: { cookie: mergeCookies(cookie, response.headers['set-cookie']) }
      })

      // As the maintainer gave it, not the canonical link the API answered.
      expect(pageOf(again.payload).getByLabelText('SharePoint link to the document (optional)')).toHaveValue(sourceLink)
    })

    test('GET /create-guidance/upload-guide/metadata shows the scheme year, 2026, chosen and fixed', async () => {
      const devCookie = await loginAsDevUser(server)
      const cookie = await completeParse(server, devCookie)
      mockSchemes()
      nock(GUIDANCE_API_BASE_URL).get('/guides/staging/file-1').once().reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({ processing: processingResponse({ status: 'complete' }) }))

      const { payload } = await server.inject({ method: 'GET', url: '/create-guidance/upload-guide/metadata', headers: { cookie } })

      const page = pageOf(payload)
      const year = page.getByRole('radio', { name: '2026' })
      expect(page.getByRole('group', { name: 'Scheme year' })).toContainElement(year)
      expect(year).toHaveAttribute('name', 'schemeYear')
      expect(year).toBeChecked()
      expect(year).toBeDisabled()
    })
  })

  describe('When not logged in', () => {
    test('GET /create-guidance/upload-guide/metadata redirects to /', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide/metadata'
      })

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(response.headers.location).toBe('/')
    })
  })
})
