import { constants as statusCodes } from 'node:http2'

import { within } from '@testing-library/dom'
import nock from 'nock'

import { config } from '../../../../src/config/config.js'
import { createServer } from '../../../../src/server/server.js'
import { guideLinksResponse, guideResponse, linkNowResponse, linkedGuideResponse } from '../../../fixtures/guidance-api.js'
import { postWithCrumb } from '../../helpers/crumb.js'
import { mergeCookies } from '../../helpers/cookies.js'
import { loginAsDevUser } from '../../helpers/login.js'
import { pageOf } from '../../helpers/page.js'

const GUIDANCE_API_BASE_URL = config.get('guidanceApi.baseUrl')
const GUIDE_ID = '0199b8a2-4c1e-7b3a-9d2f-6a1e3c5b7d90'
const FORM = 'https://example.sharepoint.com/:w:/r/teams/Team1234/Claims/The%20Claim%20Form.docx?d=w1'

const MARKDOWN = [
  '# Claiming the SFI payment',
  '',
  '## Introduction',
  '',
  `Fill in [the claim form](${FORM}), then read [the rules](https://www.gov.uk/rules).`
].join('\n')

const FOLDER = 'https://example.sharepoint.com/teams/Team1234/Claims/Forms/AllItems.aspx?id=%2Fteams%2FTeam1234%2FClaims%2FGeneral'

function mockGuide (links = guideLinksResponse(), markdown = MARKDOWN) {
  nock(GUIDANCE_API_BASE_URL)
    .get(`/guides/${GUIDE_ID}`).reply(statusCodes.HTTP_STATUS_OK, guideResponse({ id: GUIDE_ID }))
    .get(`/guides/${GUIDE_ID}/content`).reply(statusCodes.HTTP_STATUS_OK, markdown, { 'Content-Type': 'text/plain' })

  return nock(GUIDANCE_API_BASE_URL)
    .get(`/guides/${GUIDE_ID}/links`).reply(statusCodes.HTTP_STATUS_OK, links)
}

/** The section being read, as drawn without the viewer. */
function fallbackOf (page) {
  return page.document.querySelector('.app-guide-markdown__fallback')
}

describe('the icon beside a guide\'s link', () => {
  const enforcingRoles = config.get('auth.enforceRoles')
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
    nock.disableNetConnect()
  })

  afterEach(() => {
    nock.cleanAll()
    vi.unstubAllEnvs()
    config.set('auth.enforceRoles', enforcingRoles)
  })

  afterAll(async () => {
    nock.enableNetConnect()
    await server?.stop({ timeout: 0 })
  })

  async function guidePage () {
    const cookie = await loginAsDevUser(server)
    const { payload } = await server.inject({ method: 'GET', url: `/guides/${GUIDE_ID}`, headers: { cookie } })

    return pageOf(payload)
  }

  test('is beside a link to a Word document, naming the link, and goes to its page', async () => {
    mockGuide()

    const page = await guidePage()

    const icon = within(fallbackOf(page)).getByRole('link', { name: 'Where this link goes: the claim form' })
    expect(icon).toHaveAttribute('href', `/guides/${GUIDE_ID}/links/version-1.1`)
    expect(icon.previousElementSibling).toHaveTextContent('the claim form')
  })

  test('is given to the viewer for the same links, once for the whole page', async () => {
    mockGuide()

    const page = await guidePage()

    const lists = page.document.querySelectorAll('script[id="guide:link-pages"]')
    expect(lists).toHaveLength(1)
    expect(JSON.parse(lists[0].textContent)).toEqual([{
      href: FORM,
      text: 'the claim form',
      picture: null,
      page: `/guides/${GUIDE_ID}/links/version-1.1`
    }])
  })

  test('is beside no other link', async () => {
    mockGuide()

    const page = await guidePage()

    expect(within(fallbackOf(page)).getAllByRole('link', { name: /^Where this link goes/ })).toHaveLength(1)
  })

  test('is not there for a viewer, and their page does not ask for the links', async () => {
    config.set('auth.enforceRoles', true)
    vi.stubEnv('DEV_USER_ROLES', 'Hub.Viewer')
    const links = mockGuide()

    const page = await guidePage()

    expect(within(fallbackOf(page)).queryByRole('link', { name: /^Where this link goes/ })).toBeNull()
    expect(links.isDone()).toBe(false)
  })

  test('is not there when the links listed are of another version', async () => {
    mockGuide(guideLinksResponse({ versionId: 'version-0' }))

    const page = await guidePage()

    expect(within(fallbackOf(page)).queryByRole('link', { name: /^Where this link goes/ })).toBeNull()
  })

  test.each([
    ['cannot answer', statusCodes.HTTP_STATUS_INTERNAL_SERVER_ERROR],
    ['has no list of links yet', statusCodes.HTTP_STATUS_NOT_FOUND]
  ])('is not there, and the guide is, when the API %s', async (_case, status) => {
    nock(GUIDANCE_API_BASE_URL)
      .get(`/guides/${GUIDE_ID}`).reply(statusCodes.HTTP_STATUS_OK, guideResponse({ id: GUIDE_ID }))
      .get(`/guides/${GUIDE_ID}/content`).reply(statusCodes.HTTP_STATUS_OK, MARKDOWN, { 'Content-Type': 'text/plain' })
      .get(`/guides/${GUIDE_ID}/links`).reply(status)

    const page = await guidePage()

    const fallback = within(fallbackOf(page))
    expect(fallback.getByRole('link', { name: /^the claim form/ })).toBeInTheDocument()
    expect(fallback.queryByRole('link', { name: /^Where this link goes/ })).toBeNull()
    expect(JSON.parse(page.document.getElementById('guide:link-pages').textContent)).toEqual([])
  })

  test('is beside each link that holds only a picture, by its picture', async () => {
    const checks = '../assets/0a1b2c.png'
    const reductions = '../assets/9f8e7d.png'
    const listed = (id, picture) => ({ ...guideLinksResponse().items[0], id, href: FOLDER, kind: 'folder', text: '', picture })
    mockGuide(
      guideLinksResponse({ items: [listed('version-1.2', reductions), listed('version-1.1', checks)] }),
      `# Claiming the SFI payment\n\n## Introduction\n\nSee [![](${checks})](${FOLDER}) and [![](${reductions})](${FOLDER}).`
    )

    const page = await guidePage()

    expect(within(fallbackOf(page)).getAllByRole('link', { name: 'Where this link goes' }).map(icon => icon.getAttribute('href'))).toEqual([
      `/guides/${GUIDE_ID}/links/version-1.1`,
      `/guides/${GUIDE_ID}/links/version-1.2`
    ])
  })

  test('is beside a link that holds only a picture with alt text, by its picture, as the API reads it', async () => {
    const checks = '../assets/0a1b2c.png'
    mockGuide(
      guideLinksResponse({ items: [{ ...guideLinksResponse().items[0], href: FOLDER, kind: 'folder', text: '', picture: checks }] }),
      `# Claiming the SFI payment\n\n## Introduction\n\nSee [![Checks](${checks})](${FOLDER}).`
    )

    const page = await guidePage()

    expect(within(fallbackOf(page)).getByRole('link', { name: 'Where this link goes' })).toBeInTheDocument()
  })

  test('is beside a link of words and a picture with alt text, by its words alone, as the API reads them', async () => {
    mockGuide(guideLinksResponse(), `# Claiming the SFI payment\n\n## Introduction\n\nFill in [the claim ![Form](../assets/0a1b2c.png) form](${FORM}).`)

    const page = await guidePage()

    expect(within(fallbackOf(page)).getByRole('link', { name: 'Where this link goes: the claim form' })).toBeInTheDocument()
  })

  test('is beside a link whose words the guide writes with an entity, as the API reads them', async () => {
    mockGuide(
      guideLinksResponse({ items: [{ ...guideLinksResponse().items[0], text: 'Terms & conditions' }] }),
      `# Claiming the SFI payment\n\n## Introduction\n\nRead the [Terms &amp; conditions](${FORM}).`
    )

    const page = await guidePage()

    expect(within(fallbackOf(page)).getByRole('link', { name: 'Where this link goes: Terms & conditions' })).toBeInTheDocument()
  })

  test.each([
    ['a hard break', `[the claim\\\nform](${FORM})`],
    ['a <br>', `[the claim<br>form](${FORM})`]
  ])('is beside a link broken over two lines by %s, read as a space, as the API reads it', async (_break, link) => {
    mockGuide(guideLinksResponse(), `# Claiming the SFI payment\n\n## Introduction\n\nFill in ${link}.`)

    const page = await guidePage()

    expect(within(fallbackOf(page)).getByRole('link', { name: 'Where this link goes: the claim form' })).toBeInTheDocument()
  })

  test('is not there beside a link whose words are not those listed', async () => {
    mockGuide(guideLinksResponse({ items: [{ ...guideLinksResponse().items[0], text: 'the old claim form' }] }))

    const page = await guidePage()

    expect(within(fallbackOf(page)).queryByRole('link', { name: /^Where this link goes/ })).toBeNull()
  })

  test('is followed, once a guide is chosen for a link, by a message saying where the link goes now', async () => {
    nock(GUIDANCE_API_BASE_URL)
      .put(`/guides/${GUIDE_ID}/links/version-1.1/choice`)
      .reply(statusCodes.HTTP_STATUS_OK, linkNowResponse({ goesTo: linkedGuideResponse() }))
    let cookie = await loginAsDevUser(server)
    const posted = await postWithCrumb(server, {
      url: `/guides/${GUIDE_ID}/links/version-1.1`,
      payload: { guideId: 'guide-2' },
      headers: { cookie }
    })
    cookie = mergeCookies(cookie, posted.headers['set-cookie'])
    mockGuide()

    const { payload } = await server.inject({ method: 'GET', url: posted.headers.location, headers: { cookie } })

    expect(pageOf(payload).getByRole('heading', { name: '‘the claim form’ now goes to ‘Fill in the claim form’' })).toBeInTheDocument()
  })
})
