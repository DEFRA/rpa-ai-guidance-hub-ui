import { constants as statusCodes } from 'node:http2'

import nock from 'nock'

import { config } from '../../../../../../../src/config/config.js'
import { createServer } from '../../../../../../../src/server/server.js'
import * as cdpUploaderFixtures from '../../../../../../fixtures/cdp-uploader.js'
import * as guidanceApiFixtures from '../../../../../../fixtures/guidance-api.js'
import { CHECKING_MESSAGES } from '../../../../../../fixtures/messages.js'
import * as bulkUpload from '../../../../../helpers/bulk-upload.js'
import { errorSummaryOf, pageOf } from '../../../../../helpers/page.js'

const UPLOAD_URL = '/admin/guides/upload'
const PROCESSING_URL = '/admin/guides/upload/processing'
const STATUS_URL = `${PROCESSING_URL}/status`
const BATCH_URL = `/admin/guides/batches/${bulkUpload.ZIP_FILE_ID}`

function rejectedScan (file) {
  return {
    numberOfRejectedFiles: 1,
    form: { file: cdpUploaderFixtures.rejectedFile(file) }
  }
}

function mockUnsentUpload (uploadId) {
  bulkUpload.mockScan({ uploadStatus: 'initiated', form: {} }, uploadId)
}

describe('Bulk upload processing page', () => {
  const originalFlag = config.get('featureFlags.guideManagement')

  let server
  let browser

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
    nock.disableNetConnect()
  })

  afterAll(async () => {
    nock.enableNetConnect()
    await server.stop()
  })

  beforeEach(async () => {
    config.set('featureFlags.guideManagement', true)
    browser = await bulkUpload.browseAsAdmin(server)
  })

  afterEach(() => {
    config.set('featureFlags.guideManagement', originalFlag)
    vi.unstubAllEnvs()
    vi.useRealTimers()
    nock.cleanAll()
  })

  async function startUpload () {
    bulkUpload.mockInitiate()
    await browser.get(UPLOAD_URL)
  }

  test.each([PROCESSING_URL, STATUS_URL])(
    '%s is not found with guide management off',
    async (url) => {
      config.set('featureFlags.guideManagement', false)

      const response = await browser.get(url)

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
    }
  )

  describe('with no upload in the session', () => {
    test('goes to the form', async () => {
      const response = await browser.get(PROCESSING_URL)

      expect(response.headers.location).toBe(UPLOAD_URL)
    })

    test('polls as an error', async () => {
      const response = await browser.get(STATUS_URL)

      expect(response.result).toMatchObject({
        message: CHECKING_MESSAGES.expired,
        isError: true,
        uploadAgain: true
      })
    })
  })

  describe('while the file is scanned', () => {
    beforeEach(async () => {
      await startUpload()
      bulkUpload.mockScan({ uploadStatus: 'pending' })
    })

    test('says so, and polls every second for half an hour', async () => {
      const page = await browser.getPage(PROCESSING_URL)

      expect(page.getByRole('status'))
        .toHaveTextContent(CHECKING_MESSAGES.scanning)
      expect(page.getByRole('progressbar'))
        .toHaveAttribute('aria-valuenow', '25')
      expect(page.getByRole('link', { name: 'check progress' }))
        .toHaveAttribute('href', PROCESSING_URL)

      const panel = page.document.querySelector('[data-poll-url]')
      expect(panel).toHaveAttribute('data-poll-url', STATUS_URL)
      expect(panel).toHaveAttribute('data-poll-limit-ms', '1800000')
      expect(panel).toHaveAttribute('data-poll-interval-ms', '1000')
    })

    test('polls as unfinished', async () => {
      const response = await browser.get(STATUS_URL)

      expect(response.result).toMatchObject({
        label: CHECKING_MESSAGES.scanning,
        isComplete: false,
        isError: false
      })
    })
  })

  describe('when the file is clean', () => {
    beforeEach(async () => {
      await startUpload()
      bulkUpload.mockScan()
    })

    test('goes to the address of the zip file', async () => {
      const response = await browser.get(PROCESSING_URL)

      expect(response.headers.location).toBe(BATCH_URL)
    })

    test('polls for the checks that follow', async () => {
      bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse())

      const response = await browser.get(STATUS_URL)

      expect(response.result).toMatchObject({
        percentage: 100,
        label: CHECKING_MESSAGES.checked,
        isComplete: true
      })
    })

    test('waits for the API to pick it up', async () => {
      bulkUpload.mockNoBatch()

      const response = await browser.get(STATUS_URL)

      expect(response.result).toMatchObject({
        percentage: 50,
        label: CHECKING_MESSAGES.readingManifest,
        isError: false
      })
    })

    test('stops waiting after 2 minutes', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      await browser.get(PROCESSING_URL)
      vi.setSystemTime(Date.now() + 2 * 60 * 1000)
      bulkUpload.mockNoBatch()

      const response = await browser.get(BATCH_URL)

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
      expect(pageOf(response.payload).getByRole('heading', { level: 1 }))
        .toHaveTextContent('We cannot find this upload')
    })
  })

  describe('when the file is refused', () => {
    beforeEach(async () => {
      await startUpload()
    })

    test.each([
      [
        'of the wrong type',
        rejectedScan({
          errorCode: 'FILE_INVALID_TYPE',
          errorMessage: 'The selected file must be a ZIP'
        }),
        CHECKING_MESSAGES.wrongType
      ],
      [
        'with a virus',
        rejectedScan({
          errorCode: 'FILE_VIRUS',
          errorMessage: 'Raw uploader text'
        }),
        CHECKING_MESSAGES.virus
      ],
      [
        'with nothing in it',
        rejectedScan({ errorCode: 'FILE_EMPTY', errorMessage: 'Raw' }),
        CHECKING_MESSAGES.empty
      ],
      [
        'that is too large',
        rejectedScan({ errorCode: 'FILE_TOO_LARGE', errorMessage: 'Raw' }),
        CHECKING_MESSAGES.tooLarge
      ],
      [
        'that could not be scanned',
        rejectedScan({ errorCode: 'FILE_UPLOAD_FAILED', errorMessage: 'Raw' }),
        CHECKING_MESSAGES.notUploaded
      ],
      [
        'for no given reason',
        rejectedScan({ hasError: false }),
        CHECKING_MESSAGES.notUploaded
      ],
      ['as missing', { form: {} }, CHECKING_MESSAGES.noFile]
    ])('the form says a file was %s, once', async (_name, scan, message) => {
      bulkUpload.mockScan(scan)
      const refused = await browser.get(PROCESSING_URL)

      bulkUpload.mockScan(scan)
      bulkUpload.mockInitiate('a-new-upload')
      const page = await browser.getPage(UPLOAD_URL)

      expect(refused.headers.location).toBe(UPLOAD_URL)
      expect(errorSummaryOf(page).getByRole('link', { name: message }))
        .toHaveAttribute('href', '#guidesZipFile')
      expect(page.getByLabelText('Upload a zip file'))
        .toHaveAccessibleDescription(expect.stringContaining(message))
      expect(page.document.title).toMatch(/^Error: /)

      mockUnsentUpload('a-new-upload')
      const next = await browser.getPage(UPLOAD_URL)

      expect(next.queryByRole('alert')).not.toBeInTheDocument()
    })

    test('polling says so, and offers a new upload', async () => {
      bulkUpload.mockScan(rejectedScan({
        errorCode: 'FILE_VIRUS',
        errorMessage: 'Raw uploader text'
      }))

      const response = await browser.get(STATUS_URL)

      expect(response.result).toMatchObject({
        percentage: 25,
        label: CHECKING_MESSAGES.rejectedLabel,
        message: CHECKING_MESSAGES.virus,
        isError: true,
        uploadAgain: true
      })
    })
  })

  describe('when the upload is unknown', () => {
    beforeEach(async () => {
      await startUpload()
      bulkUpload.mockUnknownUpload()
    })

    test('asks for the zip file again', async () => {
      const response = await browser.get(PROCESSING_URL)
      const page = pageOf(response.payload)

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
      expect(page.getByRole('heading', { level: 1 }))
        .toHaveTextContent('We cannot find this upload')
      expect(page.getByRole('button', { name: 'Upload the zip file again' }))
        .toHaveAttribute('href', UPLOAD_URL)
    })

    test('polls as an error', async () => {
      const response = await browser.get(STATUS_URL)

      expect(response.result).toMatchObject({
        label: CHECKING_MESSAGES.expiredLabel,
        message: CHECKING_MESSAGES.expired,
        detail: CHECKING_MESSAGES.expiredDetail,
        isError: true,
        uploadAgain: true
      })
    })
  })
})
