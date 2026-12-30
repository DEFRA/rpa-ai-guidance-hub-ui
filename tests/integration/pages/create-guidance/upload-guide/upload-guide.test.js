import { constants as statusCodes } from 'node:http2'

import nock from 'nock'

import { initiateUploadResponse, rejectedFile, uploadStatusResponse } from '../../../../fixtures/cdp-uploader.js'
import { guideTitlesResponse, stagedDocumentResponse, processingResponse } from '../../../../fixtures/guidance-api.js'
import { createServer } from '../../../../../src/server/server.js'
import { loginAsDevUser } from '../../../helpers/login.js'
import { mergeCookies } from '../../../helpers/cookies.js'
import { errorSummaryOf, pageOf } from '../../../helpers/page.js'
import { config } from '../../../../../src/config/config.js'
import { UPLOAD_MESSAGES, UPLOAD_STEP_MESSAGES } from '../../../../fixtures/messages.js'

const CDP_UPLOADER_URL = config.get('cdpUploader.baseUrl')
const GUIDANCE_API_URL = config.get('guidanceApi.baseUrl')

/**
 * Starts a migration by hitting the upload-guide page for the first time,
 * standing in for a real cdp-uploader /initiate call, and returns the
 * uploadId and the session cookie carrying it - the yar session cookie
 * isn't issued until this GET first writes to session, so the caller's
 * cookie won't yet include it.
 */
async function startMigration (server, cookie) {
  const uploadId = 'u-123'

  nock(CDP_UPLOADER_URL).post('/initiate').reply(statusCodes.HTTP_STATUS_OK, initiateUploadResponse({ uploadId }))

  const get = await server.inject({
    method: 'GET',
    url: '/create-guidance/upload-guide',
    headers: { cookie }
  })

  expect(get.statusCode).toBe(statusCodes.HTTP_STATUS_OK)

  return { uploadId, cookie: mergeCookies(cookie, get.headers['set-cookie']) }
}

describe('#uploadGuideController', () => {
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

  test('GET /create-guidance/upload-guide when no migration started initiates one and renders the upload form', async () => {
    const cookie = await loginAsDevUser(server)

    nock(CDP_UPLOADER_URL).post('/initiate').reply(statusCodes.HTTP_STATUS_OK, initiateUploadResponse({ uploadId: 'u-123' }))

    const { statusCode, payload } = await server.inject({
      method: 'GET',
      url: '/create-guidance/upload-guide',
      headers: { cookie }
    })

    expect(statusCode).toBe(statusCodes.HTTP_STATUS_OK)
    expect(pageOf(payload).getByRole('heading', { level: 1, name: 'Upload guidance' })).toBeInTheDocument()
  })

  test('GET /create-guidance/upload-guide titles the page as its heading names it, Upload guidance', async () => {
    const cookie = await loginAsDevUser(server)
    nock(CDP_UPLOADER_URL).post('/initiate').reply(statusCodes.HTTP_STATUS_OK, initiateUploadResponse({ uploadId: 'u-123' }))

    const { payload } = await server.inject({ method: 'GET', url: '/create-guidance/upload-guide', headers: { cookie } })

    const page = pageOf(payload)
    expect(page.getByRole('heading', { level: 1, name: 'Upload guidance' })).toBeInTheDocument()
    expect(page.document.title).toBe('Upload guidance | RPA Guidance Hub')
  })

  describe('once a migration has been started', () => {
    test('renders the upload page while the upload form has not been submitted', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'initiated' }))

      const { statusCode, payload } = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide',
        headers: { cookie }
      })

      const page = pageOf(payload)
      const file = page.getByLabelText('Upload a file')
      expect(statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(page.getByRole('heading', { level: 1, name: 'Upload guidance' })).toBeInTheDocument()
      expect(file.form).toHaveAttribute('action', `/upload-and-scan/${uploadId}`)
      expect(file.form).toHaveAttribute('data-upload-form')
      expect(file).toHaveAttribute('type', 'file')
      expect(file).toHaveAttribute('accept', '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document')
      expect(page.queryByRole('alert')).not.toBeInTheDocument()
    })

    test('tells the browser not to keep the form, which cdp-uploader refuses if it is sent twice', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'initiated' }))

      const { headers } = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide',
        headers: { cookie }
      })

      expect(headers['cache-control']).toBe('no-store')
    })

    test('redirects to the processing page while the upload is still being scanned', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'pending' }))

      const { statusCode, headers } = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide',
        headers: { cookie }
      })

      expect(statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(headers.location).toBe('/create-guidance/upload-guide/processing')
    })

    test('renders a form for a fresh upload, with no error, in place of a rejected upload\'s spent form', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({
        uploadStatus: 'ready',
        numberOfRejectedFiles: 1,
        form: { file: rejectedFile() }
      }))
      nock(CDP_UPLOADER_URL).post('/initiate').reply(statusCodes.HTTP_STATUS_OK, initiateUploadResponse({ uploadId: 'u-fresh' }))

      const { statusCode, payload } = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide',
        headers: { cookie }
      })

      const page = pageOf(payload)
      expect(statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(page.getByLabelText('Upload a file').form).toHaveAttribute('action', '/upload-and-scan/u-fresh')
      expect(page.queryByRole('alert')).not.toBeInTheDocument()
      expect(page.document.title).not.toMatch(/^Error:/)
    })

    test('renders a form for a fresh upload, asking for a document in an error linked to the file field, in place of an upload sent with no file', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'ready', form: {}, numberOfRejectedFiles: 0 }))
      nock(CDP_UPLOADER_URL).post('/initiate').reply(statusCodes.HTTP_STATUS_OK, initiateUploadResponse({ uploadId: 'u-fresh' }))

      const { statusCode, payload } = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide',
        headers: { cookie }
      })

      const page = pageOf(payload)
      const file = page.getByLabelText('Upload a file')
      expect(statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(file.form).toHaveAttribute('action', '/upload-and-scan/u-fresh')
      expect(errorSummaryOf(page).getByRole('heading', { name: 'There is a problem' })).toBeInTheDocument()
      // The link names the file field by its id.
      expect(errorSummaryOf(page).getByRole('link', { name: UPLOAD_STEP_MESSAGES.noFile })).toHaveAttribute('href', `#${file.id}`)
      expect(file).toHaveAccessibleDescription(expect.stringContaining(UPLOAD_STEP_MESSAGES.noFile))
      expect(page.document.title).toMatch(/^Error: /)
    })

    test('asks for a document once: the form shown again has no error', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'ready', form: {}, numberOfRejectedFiles: 0 }))
      nock(CDP_UPLOADER_URL).post('/initiate').reply(statusCodes.HTTP_STATUS_OK, initiateUploadResponse({ uploadId: 'u-fresh' }))

      const first = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide',
        headers: { cookie }
      })

      nock(CDP_UPLOADER_URL).get('/status/u-fresh').reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'initiated' }))

      const second = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide',
        headers: { cookie: mergeCookies(cookie, first.headers['set-cookie']) }
      })

      const page = pageOf(second.payload)
      expect(page.getByLabelText('Upload a file').form).toHaveAttribute('action', '/upload-and-scan/u-fresh')
      expect(page.queryByRole('alert')).not.toBeInTheDocument()
    })

    test('redirects to the new-or-update question once the upload has scanned clean and parsing is complete', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).persist().get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'ready' }))
      nock(GUIDANCE_API_URL).persist().get('/guides/staging/file-1').reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({ processing: processingResponse({ status: 'complete' }) }))

      // Scanning is already done, but parsing hasn't been checked on a poll of
      // its own yet, so the user is sent to the processing page rather than
      // straight to metadata.
      const first = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide',
        headers: { cookie }
      })

      expect(first.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(first.headers.location).toBe('/create-guidance/upload-guide/processing')

      const cookieAfterFirst = mergeCookies(cookie, first.headers['set-cookie'])

      // A poll of the processing status endpoint actually checks (and completes) parsing.
      const poll = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide/processing/status',
        headers: { cookie: cookieAfterFirst }
      })

      const { statusCode, headers } = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide',
        headers: { cookie: mergeCookies(cookieAfterFirst, poll.headers['set-cookie']) }
      })

      expect(statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(headers.location).toBe('/create-guidance/upload-guide/new-or-update')

      nock.cleanAll()
    })

    test('redirects to the processing page while a staged file is parsed', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))
      const visit = (url, visitCookie) => server.inject({ method: 'GET', url, headers: { cookie: visitCookie } })

      // Once only: a later call to cdp-uploader fails the test.
      nock(CDP_UPLOADER_URL).get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'ready' }))
      nock(GUIDANCE_API_URL).persist().get('/guides/staging/file-1').reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({ processing: processingResponse({ status: 'in_progress' }) }))

      const scanned = await visit('/create-guidance/upload-guide/processing/status', cookie)
      const scannedCookie = mergeCookies(cookie, scanned.headers['set-cookie'])

      const staged = await visit('/create-guidance/upload-guide/processing/status', scannedCookie)
      const stagedCookie = mergeCookies(scannedCookie, staged.headers['set-cookie'])

      const { statusCode, headers } = await visit('/create-guidance/upload-guide', stagedCookie)

      expect(statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(headers.location).toBe('/create-guidance/upload-guide/processing')
    })

    test('shows a notification on the new-or-update page, once only', async () => {
      const { uploadId, cookie } = await startMigration(server, await loginAsDevUser(server))

      nock(CDP_UPLOADER_URL).persist().get(`/status/${uploadId}`).reply(statusCodes.HTTP_STATUS_OK, uploadStatusResponse({ uploadStatus: 'ready' }))
      nock(GUIDANCE_API_URL).persist().get('/guides/staging/file-1').reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({ processing: processingResponse({ status: 'complete' }) }))
      nock(GUIDANCE_API_URL).persist().get('/search/titles').query(true).reply(statusCodes.HTTP_STATUS_OK, guideTitlesResponse({ items: [] }))

      const initial = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide',
        headers: { cookie }
      })

      const cookieAfterInitial = mergeCookies(cookie, initial.headers['set-cookie'])

      // Poll the processing status endpoint so parsing actually gets checked and completes.
      const poll = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide/processing/status',
        headers: { cookie: cookieAfterInitial }
      })

      const readyCookie = mergeCookies(cookieAfterInitial, poll.headers['set-cookie'])

      await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide',
        headers: { cookie: readyCookie }
      })

      const first = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide/new-or-update',
        headers: { cookie: readyCookie }
      })

      expect(first.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(pageOf(first.payload).getByRole('region', { name: 'Important' })).toHaveTextContent(UPLOAD_MESSAGES.alreadyUploaded)

      const second = await server.inject({
        method: 'GET',
        url: '/create-guidance/upload-guide/new-or-update',
        headers: { cookie: mergeCookies(readyCookie, first.headers['set-cookie']) }
      })

      expect(second.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(pageOf(second.payload).queryByRole('region', { name: 'Important' })).not.toBeInTheDocument()

      nock.cleanAll()
    })
  })
})
