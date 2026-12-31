import { constants as statusCodes } from 'node:http2'

import nock from 'nock'

import { config } from '../../../../../../src/config/config.js'
import { createServer } from '../../../../../../src/server/server.js'
import * as guidanceApiFixtures from '../../../../../fixtures/guidance-api.js'
import { CHECKING_MESSAGES } from '../../../../../fixtures/messages.js'
import * as bulkUpload from '../../../../helpers/bulk-upload.js'
import { pageOf } from '../../../../helpers/page.js'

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

  test.each([BATCH_URL, STATUS_URL, PROBLEMS_URL])(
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
      .toHaveAttribute('aria-valuenow', '83.3')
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

  test('goes to the review once checked', async () => {
    bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse())

    const response = await browser.get(BATCH_URL)

    expect(response.headers.location).toBe(`${BATCH_URL}/review`)
  })

  test('polls as complete once checked', async () => {
    bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse())

    const response = await browser.get(STATUS_URL)

    expect(response.result).toMatchObject({
      label: CHECKING_MESSAGES.checked,
      isComplete: true
    })
  })

  test('polls with the steps passed', async () => {
    bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse({
      guides: Array.from({ length: 10 }, () => guideWith('complete'))
    }))

    const response = await browser.get(STATUS_URL)

    expect(response.result.passed).toEqual([
      { percentage: 50, label: CHECKING_MESSAGES.readingManifest },
      { percentage: 65, label: 'Checking documents: 3 of 10 done' },
      { percentage: 75, label: 'Checking documents: 5 of 10 done' },
      { percentage: 90, label: 'Checking documents: 8 of 10 done' },
      { percentage: 100, label: 'Checking documents: 10 of 10 done' }
    ])
  })

  test('polls with only the manifest passed when it has problems', async () => {
    bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse({
      status: 'failed',
      guides: []
    }))

    const response = await browser.get(STATUS_URL)

    expect(response.result.passed).toEqual([
      { percentage: 50, label: CHECKING_MESSAGES.readingManifest }
    ])
  })

  describe('when the batch failed', () => {
    beforeEach(() => {
      bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse({
        status: 'failed',
        problems: [guidanceApiFixtures.batchProblemResponse()]
      }))
    })

    test('goes to the problems', async () => {
      const response = await browser.get(BATCH_URL)

      expect(response.headers.location).toBe(PROBLEMS_URL)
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

  test.each([BATCH_URL, PROBLEMS_URL])(
    '%s asks for an expired zip file again',
    async (url) => {
      bulkUpload.mockNoBatch()

      const response = await browser.get(url)

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
      expect(pageOf(response.payload).getByRole('heading', { level: 1 }))
        .toHaveTextContent('We cannot find this upload')
    }
  )

  test('is an error page when the API is down', async () => {
    nock(config.get('guidanceApi.baseUrl'))
      .get(`/guides/staging/batches/${bulkUpload.ZIP_FILE_ID}`)
      .reply(statusCodes.HTTP_STATUS_SERVICE_UNAVAILABLE)

    const response = await browser.get(BATCH_URL)

    expect(response.statusCode)
      .toBe(statusCodes.HTTP_STATUS_INTERNAL_SERVER_ERROR)
  })
})
