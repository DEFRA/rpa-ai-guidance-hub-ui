import { constants as statusCodes } from 'node:http2'

import { within } from '@testing-library/dom'
import nock from 'nock'

import { config } from '../../../../src/config/config.js'
import { createServer } from '../../../../src/server/server.js'
import { caseResponse, guideResponse, userResponse, versionResponse } from '../../../fixtures/guidance-api.js'
import { loginAsDevUser } from '../../helpers/login.js'
import { pageOf } from '../../helpers/page.js'

const GUIDANCE_API_BASE_URL = config.get('guidanceApi.baseUrl')
const GUIDE_ID = '0199b8a2-4c1e-7b3a-9d2f-6a1e3c5b7d90'
const GUIDE_URL = `/guides/${GUIDE_ID}`
const TITLE = 'CS MA Claim – Parcels not under control of SBI at signoff 2026'
const MARKDOWN = '# A guide\n\n## Introduction\n\nStart here.\n\n## Close case\n\nClose it.'
const BOOKMARKED = [{ id: GUIDE_ID, title: TITLE, bookmarks: [{ sectionId: 's-1', section: 'introduction', heading: 'Introduction', position: 0 }] }]

describe('The bar that repeats a guide\'s title', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
    nock.disableNetConnect()
  })

  afterEach(() => {
    nock.cleanAll()
  })

  afterAll(async () => {
    nock.enableNetConnect()
    await server.stop({ timeout: 0 })
  })

  async function guidePage ({ title = TITLE, cases = [] } = {}) {
    const { id: userId } = userResponse()
    nock(GUIDANCE_API_BASE_URL)
      .get(GUIDE_URL).reply(statusCodes.HTTP_STATUS_OK, guideResponse({ id: GUIDE_ID, versions: [versionResponse({ title })] }))
      .get(`${GUIDE_URL}/content`).reply(statusCodes.HTTP_STATUS_OK, MARKDOWN, { 'Content-Type': 'text/plain' })
      .post('/users').reply(statusCodes.HTTP_STATUS_CREATED, userResponse())
      .get(`/users/${userId}`).reply(statusCodes.HTTP_STATUS_OK, userResponse({ cases }))

    const { payload } = await server.inject({ method: 'GET', url: GUIDE_URL, headers: { cookie: await loginAsDevUser(server) } })

    return pageOf(payload)
  }

  const barOf = page => page.document.querySelector('[data-guide-bar]')

  test('has the label, the title, and the version and status the top of the guide has', async () => {
    const page = await guidePage()
    const bar = within(barOf(page))
    const tagsOf = element => Array.from(element.querySelectorAll('.govuk-tag'), tag => [tag.textContent.trim(), tag.className])

    expect(bar.getByText('You’re reading')).toBeInTheDocument()
    expect(bar.getByText(TITLE)).toBeInTheDocument()
    expect(tagsOf(barOf(page)).map(([text]) => text)).toEqual([expect.stringMatching(/^Version \d/), 'Live'])
    expect(tagsOf(barOf(page))).toEqual(tagsOf(page.document.querySelector('.app-guide-byline')))
  })

  test('is hidden from screen readers, which have the title already, and has nothing to focus', async () => {
    const bar = barOf(await guidePage({ cases: [caseResponse({ guides: BOOKMARKED })] }))

    expect(bar).toHaveAttribute('aria-hidden', 'true')
    expect(bar.querySelectorAll('a, button, input, select, textarea, summary, [tabindex]')).toHaveLength(0)
  })

  test('names the case the guide is bookmarked to', async () => {
    const bar = barOf(await guidePage({ cases: [caseResponse({ ref: 'Q1234567', guides: BOOKMARKED })] }))

    expect(within(bar).getByText('Case Q1234567')).toHaveClass('govuk-tag')
  })

  test('names no case when the guide is bookmarked to none', async () => {
    const bar = barOf(await guidePage({ cases: [caseResponse({ ref: 'Q1234567' })] }))

    expect(within(bar).queryByText(/case/i)).not.toBeInTheDocument()
  })

  test('puts the part of the title that tells guides apart first in the browser\'s tab, and leaves the heading as it is', async () => {
    const page = await guidePage()

    expect(page.document.title).toBe('Parcels not under control of SBI at signoff 2026 – CS MA Claim – RPA Guidance Hub')
    expect(page.getByRole('heading', { level: 1 })).toHaveTextContent(TITLE)
  })

  test('names a guide whose title has no dash by its whole title in the browser\'s tab', async () => {
    const page = await guidePage({ title: 'Higher Tier stewardship options' })

    expect(page.document.title).toBe('Higher Tier stewardship options – RPA Guidance Hub')
  })
})
