import { constants as statusCodes } from 'node:http2'

import nock from 'nock'

import { config } from '../../../../../../src/config/config.js'
import { createServer } from '../../../../../../src/server/server.js'
import * as guidanceApiFixtures from '../../../../../fixtures/guidance-api.js'
import { CHECKING_MESSAGES } from '../../../../../fixtures/messages.js'
import * as bulkUpload from '../../../../helpers/bulk-upload.js'
import { errorSummaryOf, pageOf } from '../../../../helpers/page.js'

const BATCH_URL = `/admin/guides/batches/${bulkUpload.ZIP_FILE_ID}`
const STATUS_URL = `${BATCH_URL}/status`
const PROBLEMS_URL = `${BATCH_URL}/problems`

function guideWith (status) {
  const processing = guidanceApiFixtures.processingResponse({ status })

  return guidanceApiFixtures.batchGuideResponse({ processing })
}

describe('Bulk upload checking page', () => {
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
    nock.cleanAll()
  })

  test.each([BATCH_URL, STATUS_URL])(
    '%s is not found with guide management off',
    async (url) => {
      config.set('featureFlags.guideManagement', false)

      const response = await browser.get(url)

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
    }
  )

  test('does not look up an id that is not a uuid', async () => {
    const lookup = nock(config.get('guidanceApi.baseUrl'))
      .get('/guides/staging/batches/not-a-uuid')
      .reply(statusCodes.HTTP_STATUS_NOT_FOUND)

    const response = await browser.get('/admin/guides/batches/not-a-uuid')

    expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
    expect(pageOf(response.payload).getByText('Page not found'))
      .toBeInTheDocument()
    expect(lookup.isDone()).toBe(false)
  })

  test('shows how many documents are checked', async () => {
    bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse({
      status: 'processing',
      guides: [
        guideWith('complete'),
        guideWith('failed'),
        guideWith('in_progress')
      ]
    }))

    const page = await browser.getPage(BATCH_URL)

    expect(page.getByRole('status'))
      .toHaveTextContent('Checking documents: 2 of 3 done')
    expect(page.getByRole('progressbar'))
      .toHaveAttribute('aria-valuenow', '66')
    expect(page.queryByRole('button', { name: 'Review guides' }))
      .not.toBeInTheDocument()
  })

  test('shows the manifest being checked first', async () => {
    bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse({
      status: 'processing',
      guides: []
    }))

    const page = await browser.getPage(BATCH_URL)

    expect(page.getByRole('status'))
      .toHaveTextContent(CHECKING_MESSAGES.readingManifest)
  })

  test('has the review disabled once checked', async () => {
    bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse())

    const page = await browser.getPage(BATCH_URL)

    expect(page.getByRole('status'))
      .toHaveTextContent(CHECKING_MESSAGES.checked)
    expect(page.getByRole('button', { name: 'Review guides' })).toBeDisabled()
    expect(page.queryByRole('link', { name: 'check progress' }))
      .not.toBeInTheDocument()
  })

  describe('when the batch failed', () => {
    beforeEach(() => {
      bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse({
        status: 'failed',
        problems: [guidanceApiFixtures.batchProblemResponse()]
      }))
    })

    test('says so, with the problems disabled', async () => {
      const page = await browser.getPage(BATCH_URL)

      expect(errorSummaryOf(page).getByText(CHECKING_MESSAGES.problems))
        .toBeInTheDocument()
      expect(page.document.title).toMatch(/^Error: /)
      expect(page.getByRole('button', { name: 'See what needs fixing' }))
        .toBeDisabled()
      expect(page.getByRole('link', { name: 'Upload a new zip file' }))
        .toHaveAttribute('href', '/admin/guides/upload')
      expect(page.queryByRole('button', { name: 'Review guides' }))
        .not.toBeInTheDocument()
    })

    test('polls as an error with problems', async () => {
      const response = await browser.get(STATUS_URL)

      expect(response.result).toMatchObject({
        label: CHECKING_MESSAGES.problemsLabel,
        message: CHECKING_MESSAGES.problems,
        isError: true,
        problemsUrl: PROBLEMS_URL
      })
    })
  })

  test('asks for an expired zip file again', async () => {
    bulkUpload.mockNoBatch()

    const response = await browser.get(BATCH_URL)

    expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
    expect(pageOf(response.payload).getByRole('heading', { level: 1 }))
      .toHaveTextContent('We cannot find this upload')
  })

  test('is an error page when the API is down', async () => {
    nock(config.get('guidanceApi.baseUrl'))
      .get(`/guides/staging/batches/${bulkUpload.ZIP_FILE_ID}`)
      .reply(statusCodes.HTTP_STATUS_SERVICE_UNAVAILABLE)

    const response = await browser.get(BATCH_URL)

    expect(response.statusCode)
      .toBe(statusCodes.HTTP_STATUS_INTERNAL_SERVER_ERROR)
  })
})
