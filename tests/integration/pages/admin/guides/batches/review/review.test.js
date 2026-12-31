import { constants as statusCodes } from 'node:http2'

import { within } from '@testing-library/dom'
import nock from 'nock'

import { config } from '../../../../../../../src/config/config.js'
import { createServer } from '../../../../../../../src/server/server.js'
import * as guidanceApiFixtures from '../../../../../../fixtures/guidance-api.js'
import * as bulkUpload from '../../../../../helpers/bulk-upload.js'
import { pageOf, summaryValueOf } from '../../../../../helpers/page.js'

const GUIDE_FILE_ID = '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed'
const BATCH_URL = `/admin/guides/batches/${bulkUpload.ZIP_FILE_ID}`
const REVIEW_URL = `${BATCH_URL}/review`
const DETAILS_URL = `${BATCH_URL}/guides/${GUIDE_FILE_ID}`

const REPLACED = Object.freeze({
  guideId: 'guide-1',
  versionId: 'version-1',
  title: 'Assess late claims',
  versionNumber: '1.3'
})

function guideWith (overrides) {
  return guidanceApiFixtures.batchGuideResponse({
    fileId: GUIDE_FILE_ID,
    ...overrides
  })
}

function mockGuides (...guides) {
  bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse({
    fileId: bulkUpload.ZIP_FILE_ID,
    guides
  }))
}

function mockReferenceOptions () {
  nock(config.get('guidanceApi.baseUrl'))
    .get('/reference/schemes')
    .reply(statusCodes.HTTP_STATUS_OK, guidanceApiFixtures.schemesResponse([
      { label: 'Countryside Stewardship', shortLabel: 'CS' }
    ]))
    .get('/reference/systems')
    .reply(statusCodes.HTTP_STATUS_OK, guidanceApiFixtures.systemsResponse())
    .get('/reference/audiences')
    .reply(statusCodes.HTTP_STATUS_OK, guidanceApiFixtures.audiencesResponse())
}

describe('Bulk upload review', () => {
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

  test.each([REVIEW_URL, DETAILS_URL])(
    '%s is not found with guide management off',
    async (url) => {
      config.set('featureFlags.guideManagement', false)

      const response = await browser.get(url)

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
    }
  )

  test.each([REVIEW_URL, DETAILS_URL])(
    '%s goes back to a batch still being checked',
    async (url) => {
      bulkUpload.mockBatch(guidanceApiFixtures.guideBatchResponse({
        status: 'processing'
      }))

      const response = await browser.get(url)

      expect(response.headers.location).toBe(BATCH_URL)
    }
  )

  test.each([REVIEW_URL, DETAILS_URL])(
    '%s asks for an expired zip file again',
    async (url) => {
      bulkUpload.mockNoBatch()

      const response = await browser.get(url)

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
      expect(pageOf(response.payload).getByRole('heading', { level: 1 }))
        .toHaveTextContent('We cannot find this upload')
    }
  )

  test.each([
    ['batch', 'not-a-uuid', GUIDE_FILE_ID],
    ['guide', bulkUpload.ZIP_FILE_ID, 'not-a-uuid']
  ])('does not look up a %s id that is not a uuid', async (_name, fileId, guideFileId) => {
    const lookup = nock(config.get('guidanceApi.baseUrl'))
      .get(`/guides/staging/batches/${fileId}`)
      .reply(statusCodes.HTTP_STATUS_NOT_FOUND)

    const response = await browser.get(
      `/admin/guides/batches/${fileId}/guides/${guideFileId}`
    )

    expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
    expect(pageOf(response.payload).getByText('Page not found'))
      .toBeInTheDocument()
    expect(lookup.isDone()).toBe(false)
  })

  describe('guides', () => {
    test('are grouped by what publishing does', async () => {
      mockGuides(
        guideWith({ title: 'Record a site visit', versionNumber: '1.0' }),
        guideWith({ action: 'update', replaces: REPLACED }),
        guideWith({
          title: 'Correct a business name',
          versionNumber: '1.3',
          action: 'already_held',
          replaces: REPLACED
        }),
        guideWith({ title: 'Escalate a complaint' })
      )

      const page = await browser.getPage(REVIEW_URL)
      const created = within(page.getByRole('table', { name: 'New guides (2)' }))
      const updated = within(page.getByRole('table', {
        name: 'New versions of guides in the hub (1)'
      }))
      const held = within(page.getByRole('table', {
        name: 'Already in the hub at the same version (1)'
      }))

      expect(page.getByText('4 guides checked, no problems found'))
        .toBeInTheDocument()
      expect(page.getByText('2 new guides')).toBeInTheDocument()
      expect(page.getByText('1 new version')).toBeInTheDocument()
      expect(page.getByText('1 already in the hub at the same version'))
        .toBeInTheDocument()
      expect(created.getByRole('row', { name: /Record a site visit/ }))
        .toHaveTextContent('1.0')
      expect(created.getByRole('link', { name: 'Escalate a complaint' }))
        .toBeInTheDocument()
      expect(updated.getByRole('cell', { name: '1.3 to 2.0' }))
        .toBeInTheDocument()
      expect(held.getByRole('cell', { name: '1.3' })).toBeInTheDocument()
    })

    test('show the 24-hour expiry notice', async () => {
      mockGuides(guideWith())

      const page = await browser.getPage(REVIEW_URL)

      expect(page.getByText(/^You have 24 hours from uploading the zip file/))
        .toBeInTheDocument()
    })

    test('leave out an empty group', async () => {
      mockGuides(guideWith())

      const page = await browser.getPage(REVIEW_URL)

      expect(page.getAllByRole('table')).toHaveLength(1)
      expect(page.getByText('1 guide checked, no problems found'))
        .toBeInTheDocument()
      expect(page.getByText('1 new guide')).toBeInTheDocument()
    })

    test('link to their details', async () => {
      mockGuides(guideWith())

      const page = await browser.getPage(REVIEW_URL)

      expect(page.getByRole('link', { name: 'Assess a late claim' }))
        .toHaveAttribute('href', DETAILS_URL)
    })

    test('are named by file without a title', async () => {
      mockGuides(guideWith({ title: null }))

      const page = await browser.getPage(REVIEW_URL)

      expect(page.getByRole('link', { name: 'Late claims.docx' }))
        .toBeInTheDocument()
    })

    test('are selected unless the hub has them', async () => {
      mockGuides(
        guideWith(),
        guideWith({ fileId: 'held', title: 'Held', action: 'already_held', replaces: REPLACED })
      )

      const page = await browser.getPage(REVIEW_URL)

      expect(page.getByRole('checkbox', { name: 'Publish Assess a late claim' }))
        .toBeChecked()
      expect(page.getByRole('checkbox', { name: 'Publish Held' }))
        .not.toBeChecked()
    })

    test('cannot be selected once published', async () => {
      mockGuides(guideWith(), guideWith({ title: 'Live', guideId: 'guide-2' }))

      const page = await browser.getPage(REVIEW_URL)

      expect(page.getAllByRole('checkbox')).toHaveLength(1)
      expect(page.getByRole('row', { name: /Live/ }))
        .toHaveTextContent('Published')
    })

    test('go to publishing once all are published', async () => {
      mockGuides(guideWith({ guideId: 'guide-2' }))

      const response = await browser.get(REVIEW_URL)

      expect(response.headers.location).toBe(`${BATCH_URL}/publishing`)
    })
  })

  describe('guide details', () => {
    test('show what the manifest says', async () => {
      mockGuides(guideWith({ action: 'update', replaces: REPLACED }))
      mockReferenceOptions()

      const page = await browser.getPage(DETAILS_URL)

      expect(page.getByRole('heading', { level: 1 }))
        .toHaveTextContent('Assess a late claim')
      expect(summaryValueOf(page, 'This document is'))
        .toHaveTextContent('A new version of ‘Assess late claims’')
      expect(summaryValueOf(page, 'Version')).toHaveTextContent('1.3 to 2.0')
      expect(summaryValueOf(page, 'File')).toHaveTextContent('Late claims.docx')
      expect(summaryValueOf(page, 'SharePoint link'))
        .toHaveTextContent('https://example.sharepoint.com/Late%20claims.docx')
      expect(summaryValueOf(page, 'Scheme'))
        .toHaveTextContent('Countryside Stewardship (CS)')
      expect(summaryValueOf(page, 'Owner email'))
        .toHaveTextContent('owner@example.com')
      expect(page.queryByRole('link', { name: /^Change/ }))
        .not.toBeInTheDocument()
      expect(page.getByRole('button', { name: 'Back to all guides' }))
        .toHaveAttribute('href', REVIEW_URL)
    })

    test.each([
      ['a new guide', {}, 'A new guide'],
      [
        'one already held',
        { action: 'already_held', replaces: REPLACED },
        'The same version of ‘Assess late claims’ as the hub has already'
      ],
      [
        'a version of an untitled guide',
        { action: 'update', replaces: { ...REPLACED, title: null } },
        'A new version of ‘Assess a late claim’'
      ]
    ])('say it is %s', async (_name, guide, expected) => {
      mockGuides(guideWith(guide))
      mockReferenceOptions()

      const page = await browser.getPage(DETAILS_URL)

      expect(summaryValueOf(page, 'This document is'))
        .toHaveTextContent(expected)
    })

    test('say when no scheme is specific', async () => {
      const { metadata } = guideWith()

      mockGuides(guideWith({ metadata: { ...metadata, schemes: [] } }))
      mockReferenceOptions()

      const page = await browser.getPage(DETAILS_URL)

      expect(summaryValueOf(page, 'Scheme'))
        .toHaveTextContent('Not scheme-specific')
    })

    test('are not found for a guide not in the batch', async () => {
      mockGuides(guideWith({ fileId: 'another-guide' }))

      const response = await browser.get(DETAILS_URL)

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
    })
  })
})
