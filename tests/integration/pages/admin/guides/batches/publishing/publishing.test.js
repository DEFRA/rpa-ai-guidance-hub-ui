import { constants as statusCodes } from 'node:http2'

import nock from 'nock'

import { config } from '../../../../../../../src/config/config.js'
import { createServer } from '../../../../../../../src/server/server.js'
import * as guidanceApiFixtures from '../../../../../../fixtures/guidance-api.js'
import * as messages from '../../../../../../fixtures/messages.js'
import * as bulkUpload from '../../../../../helpers/bulk-upload.js'
import { errorSummaryOf, pageOf } from '../../../../../helpers/page.js'

const BATCH_URL = `/admin/guides/batches/${bulkUpload.ZIP_FILE_ID}`
const REVIEW_URL = `${BATCH_URL}/review`
const PUBLISHING_URL = `${BATCH_URL}/publishing`
const STATUS_URL = `${PUBLISHING_URL}/status`
const RESULTS_URL = `${BATCH_URL}/results`

const { CHECKING_MESSAGES, PUBLISHING_MESSAGES, REVIEW_MESSAGES } = messages

const CLAIM = Object.freeze({ fileId: 'claim', title: 'Assess a claim' })
const VISIT = Object.freeze({ fileId: 'visit', title: 'Record a visit' })
const SAVING = Object.freeze({ stage: 'save', status: 'in_progress' })

function guideWith (overrides) {
  const { processing, ...guide } = overrides

  return guidanceApiFixtures.batchGuideResponse({
    ...guide,
    processing: guidanceApiFixtures.processingResponse({
      status: 'complete',
      ...processing
    })
  })
}

function saveFailedWith (code) {
  return {
    stage: 'save',
    status: 'failed',
    error: guidanceApiFixtures.processingErrorResponse({ code })
  }
}

function mockGuides (...guides) {
  bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse({
    guides: guides.map(guideWith)
  }))
}

function conversions () {
  return nock(config.get('guidanceApi.baseUrl'))
    .post(`/guides/staging/batches/${bulkUpload.ZIP_FILE_ID}/conversions`)
}

function mockConversion (refused = []) {
  const requests = []

  nock(config.get('guidanceApi.baseUrl'))
    .post(
      `/guides/staging/batches/${bulkUpload.ZIP_FILE_ID}/conversions`,
      (body) => requests.push(body)
    )
    .reply(
      statusCodes.HTTP_STATUS_ACCEPTED,
      guidanceApiFixtures.batchConversionResponse({ refused })
    )

  return requests
}

describe('Bulk upload publishing', () => {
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

  async function publish (guides, refused) {
    mockGuides(...guides)
    const requests = mockConversion(refused)

    const response = await browser.post(REVIEW_URL, {
      guides: guides.map((guide) => guide.fileId)
    })

    return { requests, response }
  }

  describe('selecting guides', () => {
    test('publishes only those, as the administrator', async () => {
      mockGuides(CLAIM, VISIT)
      const requests = mockConversion()

      const response = await browser.post(REVIEW_URL, {
        guides: ['visit', 'not-in-the-batch']
      })

      expect(response.headers.location).toBe(PUBLISHING_URL)
      expect(requests).toEqual([{
        fileIds: ['visit'],
        convertedBy: {
          id: expect.any(String),
          displayName: expect.any(String)
        }
      }])
    })

    test('is an error with none', async () => {
      mockGuides(CLAIM, VISIT)

      const response = await browser.post(REVIEW_URL)
      const page = pageOf(response.payload)
      const link = errorSummaryOf(page)
        .getByRole('link', { name: REVIEW_MESSAGES.noneSelected })

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_BAD_REQUEST)
      expect(page.document.title).toMatch(/^Error: /)
      expect(page.document.querySelector(link.getAttribute('href')))
        .toBe(page.getByRole('checkbox', { name: 'Publish Assess a claim' }))
      expect(page.queryAllByRole('checkbox', { checked: true })).toEqual([])
      expect(page.getByRole('group', { name: 'Choose the guides to publish' }))
        .toHaveAccessibleDescription(`Error: ${REVIEW_MESSAGES.noneSelected}`)
    })

    test.each([
      ['still being checked', { status: 'processing' }],
      ['failed', { status: 'failed' }]
    ])('goes back to a batch %s', async (_name, batch) => {
      bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse(batch))

      const response = await browser.post(REVIEW_URL, { guides: 'file-1' })

      expect(response.headers.location).toBe(BATCH_URL)
    })

    test.each([
      ['none', {}],
      ['one', { guides: 'claim' }]
    ])('goes to publishing with %s once all are published', async (_name, payload) => {
      mockGuides({ ...CLAIM, guideId: 'guide-1' })

      const response = await browser.post(REVIEW_URL, payload)

      expect(response.headers.location).toBe(PUBLISHING_URL)
    })

    test('goes back when the API says it is not ready', async () => {
      mockGuides(CLAIM)
      conversions().reply(statusCodes.HTTP_STATUS_CONFLICT)

      const response = await browser.post(REVIEW_URL, { guides: 'claim' })

      expect(response.headers.location).toBe(BATCH_URL)
    })

    test('asks for a zip file that expires again', async () => {
      mockGuides(CLAIM)
      conversions().reply(statusCodes.HTTP_STATUS_NOT_FOUND)

      const response = await browser.post(REVIEW_URL, { guides: 'claim' })

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
    })
  })

  test.each([
    ['GET', PUBLISHING_URL],
    ['GET', RESULTS_URL],
    ['POST', RESULTS_URL],
    ['POST', REVIEW_URL]
  ])('%s %s asks for an expired zip file again', async (method, url) => {
    bulkUpload.mockNoBatch()

    const response = await (method === 'GET'
      ? browser.get(url)
      : browser.post(url))

    expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
    expect(pageOf(response.payload).getByRole('heading', { level: 1 }))
      .toHaveTextContent('We cannot find this upload')
  })

  describe('progress', () => {
    test('goes back when nothing was selected', async () => {
      mockGuides(CLAIM)

      const response = await browser.get(PUBLISHING_URL)

      expect(response.headers.location).toBe(BATCH_URL)
    })

    test('counts the guides selected', async () => {
      await publish([CLAIM, VISIT])
      mockGuides({ ...CLAIM, guideId: 'guide-1' }, VISIT, { fileId: 'other' })

      const page = await browser.getPage(PUBLISHING_URL)

      expect(page.getByRole('status'))
        .toHaveTextContent('Publishing guides: 1 of 2 done')
      expect(page.getByRole('progressbar'))
        .toHaveAttribute('aria-valuenow', '50')
      expect(page.document.querySelector('[data-poll-url]'))
        .toHaveAttribute('data-poll-interval-ms', '1000')
    })

    test('is found in another session', async () => {
      mockGuides({ ...CLAIM, processing: SAVING }, VISIT)

      const page = await browser.getPage(PUBLISHING_URL)

      expect(page.getByRole('status'))
        .toHaveTextContent('Publishing guides: 0 of 1 done')
    })

    test.each(['pending', 'in_progress'])('follows a refused guide now %s', async (status) => {
      await publish([CLAIM], [
        { fileId: 'claim', reason: 'not_started', message: 'Not started' }
      ])
      mockGuides({ ...CLAIM, processing: { stage: 'save', status } })

      const page = await browser.getPage(PUBLISHING_URL)

      expect(page.getByRole('status'))
        .toHaveTextContent('Publishing guides: 0 of 1 done')
    })

    test('goes to the results once finished', async () => {
      mockGuides({ ...CLAIM, guideId: 'guide-1' })

      const response = await browser.get(PUBLISHING_URL)

      expect(response.headers.location).toBe(RESULTS_URL)
    })

    test('polls as complete once finished', async () => {
      mockGuides({ ...CLAIM, guideId: 'guide-1' })

      const response = await browser.get(STATUS_URL)

      expect(response.result).toMatchObject({
        percentage: 100,
        label: 'Publishing finished',
        passed: [
          { percentage: 100, label: 'Publishing guides: 1 of 1 done' }
        ],
        isComplete: true
      })
    })

    test('polls as an error once expired', async () => {
      bulkUpload.mockNoBatch()

      const response = await browser.get(STATUS_URL)

      expect(response.result).toMatchObject({
        message: CHECKING_MESSAGES.expired,
        isError: true,
        uploadAgain: true
      })
    })
  })

  describe('results', () => {
    test('go back while guides are published', async () => {
      mockGuides({ ...CLAIM, processing: SAVING })

      const response = await browser.get(RESULTS_URL)

      expect(response.headers.location).toBe(PUBLISHING_URL)
    })

    test('list each guide published', async () => {
      mockGuides(
        { ...CLAIM, guideId: 'guide-1' },
        { ...VISIT, action: 'update', guideId: 'guide-2' }
      )

      const page = await browser.getPage(RESULTS_URL)

      expect(page.getByRole('heading', { level: 1 }))
        .toHaveTextContent('2 guides published')
      expect(page.getByRole('link', { name: 'Assess a claim' }))
        .toHaveAttribute('href', '/guides/guide-1')
      expect(page.getByRole('row', { name: /Record a visit/ }))
        .toHaveTextContent('New version')
      expect(page.queryByRole('table', { name: /^Not published/ }))
        .not.toBeInTheDocument()
    })

    test('say why a guide was refused', async () => {
      await publish([CLAIM, VISIT], [
        { fileId: 'visit', reason: 'guide_changed', message: 'Changed' }
      ])
      mockGuides({ ...CLAIM, guideId: 'guide-1' }, VISIT)

      const page = await browser.getPage(RESULTS_URL)

      expect(page.getByRole('heading', { level: 1 }))
        .toHaveTextContent('1 of 2 guides published')
      expect(page.getByRole('table', { name: 'Not published (1)' }))
        .toBeInTheDocument()
      expect(page.getByRole('table', { name: 'Published (1)' }))
        .toBeInTheDocument()
      expect(page.getByRole('row', { name: /Record a visit/ }))
        .toHaveTextContent(PUBLISHING_MESSAGES.guideAdded)
      expect(page.queryByRole('button', { name: /^Try again/ }))
        .not.toBeInTheDocument()
    })
  })

  describe('a refused guide', () => {
    const notStarted = {
      fileId: 'claim',
      reason: 'not_started',
      message: 'Not started'
    }

    test('shows a later failure from another session', async () => {
      await publish([CLAIM], [notStarted])
      mockGuides({ ...CLAIM, processing: SAVING })

      const publishing = await browser.getPage(PUBLISHING_URL)

      expect(publishing.getByRole('status'))
        .toHaveTextContent('Publishing guides: 0 of 1 done')

      mockGuides({ ...CLAIM, processing: saveFailedWith('source_missing') })

      const results = await browser.getPage(RESULTS_URL)

      expect(results.getByRole('row', { name: /Assess a claim/ }))
        .toHaveTextContent(PUBLISHING_MESSAGES.uploadAgain)
      expect(results.queryByRole('button', { name: /^Try again/ }))
        .not.toBeInTheDocument()
    })
  })

  describe('trying again', () => {
    test('publishes only what can be tried again', async () => {
      const failed = { ...CLAIM, processing: saveFailedWith('not_started') }
      const refused = { fileId: 'visit', reason: 'expired', message: 'Gone' }

      await publish([CLAIM, VISIT], [refused])
      mockGuides(failed, VISIT)

      const page = await browser.getPage(RESULTS_URL)

      expect(page.getByRole('button', { name: 'Try again for 1 guide' }))
        .toBeInTheDocument()

      mockGuides(failed, VISIT)
      const requests = mockConversion()
      const response = await browser.post(RESULTS_URL)

      expect(response.headers.location).toBe(PUBLISHING_URL)
      expect(requests).toMatchObject([{ fileIds: ['claim'] }])
    })

    test('forgets the earlier refusal', async () => {
      const refused = {
        fileId: 'claim',
        reason: 'not_started',
        message: 'Not started'
      }

      await publish([CLAIM], [refused])
      mockGuides(CLAIM)
      mockConversion()
      await browser.post(RESULTS_URL)
      mockGuides({ ...CLAIM, processing: SAVING })

      const page = await browser.getPage(PUBLISHING_URL)

      expect(page.getByRole('status'))
        .toHaveTextContent('Publishing guides: 0 of 1 done')
    })

    test('goes back with nothing to try', async () => {
      mockGuides({ ...CLAIM, guideId: 'guide-1' })

      const response = await browser.post(RESULTS_URL)

      expect(response.headers.location).toBe(PUBLISHING_URL)
    })
  })
})
