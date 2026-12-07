import { constants as statusCodes } from 'node:http2'

import { within } from '@testing-library/dom'
import nock from 'nock'

import { CSRF_NAME } from '../../../../../src/constants/csrf.js'
import { config } from '../../../../../src/config/config.js'
import { createServer } from '../../../../../src/server/server.js'
import { guideTitlesResponse, linkNowResponse, linkedGuideResponse, refusalResponse } from '../../../../fixtures/guidance-api.js'
import { postWithCrumb } from '../../../helpers/crumb.js'
import { loginAsDevUser } from '../../../helpers/login.js'
import { pageOf } from '../../../helpers/page.js'

const GUIDANCE_API_BASE_URL = config.get('guidanceApi.baseUrl')
const GUIDE_ID = '0199b8a2-4c1e-7b3a-9d2f-6a1e3c5b7d90'
const LINK_ID = 'version-1.1'
const LINK_URL = `/guides/${GUIDE_ID}/links/${LINK_ID}`

describe('a link\'s page', () => {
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

  function mockLink (link = linkNowResponse()) {
    return nock(GUIDANCE_API_BASE_URL).get(`/guides/${GUIDE_ID}/links/${LINK_ID}`).reply(statusCodes.HTTP_STATUS_OK, link)
  }

  async function linkPage (url = LINK_URL) {
    const cookie = await loginAsDevUser(server)
    const response = await server.inject({ method: 'GET', url, headers: { cookie } })

    return { response, page: pageOf(response.payload) }
  }

  async function choose (payload) {
    const cookie = await loginAsDevUser(server)
    const response = await postWithCrumb(server, { url: LINK_URL, payload, headers: { cookie } })

    return { response, page: pageOf(response.payload) }
  }

  function mockTitles (words = 'the claim form', titles = guideTitlesResponse()) {
    return nock(GUIDANCE_API_BASE_URL).get('/search/titles').query({ q: words }).reply(statusCodes.HTTP_STATUS_OK, titles)
  }

  /** The page's facts, as each row's key and value. */
  function rowsOf (page) {
    return [...page.document.querySelectorAll('.govuk-summary-list__row')].map(row => [
      row.querySelector('.govuk-summary-list__key').textContent.trim(),
      row.querySelector('.govuk-summary-list__value').textContent.replaceAll(/\s+/g, ' ').trim()
    ])
  }

  test('says what the link is and that it goes to its Word document', async () => {
    mockLink()

    const { page } = await linkPage()

    expect(page.getByRole('heading', { level: 1, name: 'Where this link goes' })).toBeInTheDocument()
    expect(rowsOf(page)).toEqual([
      ['Link', 'the claim form'],
      ['Word document', 'The Claim Form.docx'],
      ['Goes to', 'The Claim Form.docx (opens in new tab)'],
      ['Why', 'Nothing sends it to a guide in the hub']
    ])
    expect(page.getByRole('link', { name: 'The Claim Form.docx (opens in new tab)' })).toHaveAttribute('href', linkNowResponse().link)
  })

  test('says that it goes to the guide that came from its Word document', async () => {
    mockLink(linkNowResponse({ goesTo: linkedGuideResponse({ because: 'source-link' }) }))

    const { page } = await linkPage()

    expect(rowsOf(page).slice(2)).toEqual([
      ['Goes to', 'Fill in the claim form'],
      ['Why', 'A version of that guide came from this Word document']
    ])
    expect(page.getByRole('link', { name: 'Fill in the claim form' })).toHaveAttribute('href', `/guides/${linkedGuideResponse().guideId}`)
  })

  test('says in lower case that a guide came from a document known by its ID', async () => {
    mockLink(linkNowResponse({ kind: 'document-id', fileName: null, goesTo: linkedGuideResponse({ because: 'source-link' }) }))

    const { page } = await linkPage()

    expect(rowsOf(page)[3]).toEqual(['Why', 'A version of that guide came from this document'])
  })

  test('says what a choice for it would change', async () => {
    mockLink()

    const { page } = await linkPage()

    expect(page.getByText('A choice for this link would change 3 links in 2 guides.')).toBeInTheDocument()
  })

  test('names a folder as a folder, and counts one link in one guide', async () => {
    mockLink(linkNowResponse({ kind: 'folder', fileName: 'General', reach: { links: 1, guides: 1 } }))

    const { page } = await linkPage()

    expect(rowsOf(page)).toEqual([
      ['Link', 'the claim form'],
      ['Folder', 'General'],
      ['Goes to', 'General (opens in new tab)'],
      ['Why', 'Nothing sends it to a guide in the hub']
    ])
    expect(page.getByText('A choice for this link would change 1 link in 1 guide.')).toBeInTheDocument()
  })

  test('goes back to the guide', async () => {
    mockLink()

    const { page } = await linkPage()

    expect(within(page.document.body).getByRole('link', { name: 'Back' })).toHaveAttribute('href', `/guides/${GUIDE_ID}`)
  })

  test('is not found for a link the guide does not have', async () => {
    const asked = nock(GUIDANCE_API_BASE_URL).get(`/guides/${GUIDE_ID}/links/${LINK_ID}`).reply(statusCodes.HTTP_STATUS_NOT_FOUND, refusalResponse({ detail: 'No link' }))

    const { response } = await linkPage()

    expect([response.statusCode, asked.isDone()]).toEqual([statusCodes.HTTP_STATUS_NOT_FOUND, true])
  })

  test('is refused to a viewer, without asking for the link', async () => {
    config.set('auth.enforceRoles', true)
    vi.stubEnv('DEV_USER_ROLES', 'Hub.Viewer')
    const link = mockLink()

    const { response } = await linkPage()

    expect([response.statusCode, response.headers.location]).toEqual([statusCodes.HTTP_STATUS_FOUND, '/access-denied/role-required'])
    expect(link.isDone()).toBe(false)
  })

  test.each([
    ['choose a guide for it', LINK_URL, { guideId: 'guide-2' }, 'put'],
    ['remove its choice', `${LINK_URL}/remove`, {}, 'delete']
  ])('refuses a viewer who tries to %s, without changing it', async (_action, url, payload, method) => {
    config.set('auth.enforceRoles', true)
    vi.stubEnv('DEV_USER_ROLES', 'Hub.Viewer')
    const change = nock(GUIDANCE_API_BASE_URL)[method](`/guides/${GUIDE_ID}/links/${LINK_ID}/choice`).reply(statusCodes.HTTP_STATUS_OK, linkNowResponse())
    const cookie = await loginAsDevUser(server)

    const response = await postWithCrumb(server, { url, payload, headers: { cookie } })

    expect([response.statusCode, response.headers.location]).toEqual([statusCodes.HTTP_STATUS_FOUND, '/access-denied/role-required'])
    expect(change.isDone()).toBe(false)
  })

  describe('choosing a guide for it', () => {
    test('searches the guides\' titles for the link\'s own words at first', async () => {
      mockLink()
      mockTitles()

      const { page } = await linkPage()

      expect(page.getByRole('searchbox', { name: 'Search for the guide it should go to' })).toHaveValue('the claim form')
      expect(page.getByRole('radio', { name: 'Claiming the SFI payment' })).toHaveAttribute('value', '0199b8a2-4c1e-7b3a-9d2f-6a1e3c5b7d90')
    })

    test('searches for the words searched for', async () => {
      mockLink()
      mockTitles('claims', guideTitlesResponse({ items: [{ guideId: '0199b8a2-4c1e-7b3a-9d2f-6a1e3c5b7d91', title: 'Claims in brief' }] }))

      const { page } = await linkPage(`${LINK_URL}?q=claims`)

      expect(page.getByRole('searchbox', { name: 'Search for the guide it should go to' })).toHaveValue('claims')
      expect(page.getByRole('radio', { name: 'Claims in brief' })).toBeInTheDocument()
    })

    test('searches without sending the CSRF token', async () => {
      mockLink()
      mockTitles()

      const { page } = await linkPage()

      const search = page.getByRole('button', { name: 'Search' })
      expect(search.form).toHaveAttribute('method', 'get')
      expect(search.form).toHaveAttribute('action', LINK_URL)
      expect(search.form.elements.namedItem(CSRF_NAME)).toBeNull()
      expect(search.form.elements.namedItem('q')).toHaveValue('the claim form')
      expect(page.getByRole('button', { name: 'Choose this guide' }).form.elements.namedItem(CSRF_NAME)).toBeInTheDocument()
    })

    test('is not offered for a link a guide came from, with no choice made', async () => {
      mockLink(linkNowResponse({
        goesTo: linkedGuideResponse({ because: 'source-link' }),
        matched: linkedGuideResponse({ because: 'source-link' })
      }))

      const { page } = await linkPage()

      expect(page.queryByRole('heading', { name: 'Choose the guide it should go to' })).toBeNull()
      expect(page.queryByRole('searchbox')).toBeNull()
    })

    test('sends the link to the guide chosen, then goes back to the guide', async () => {
      const chosen = nock(GUIDANCE_API_BASE_URL)
        .put(`/guides/${GUIDE_ID}/links/${LINK_ID}/choice`, { guideId: 'guide-2' })
        .reply(statusCodes.HTTP_STATUS_OK, linkNowResponse({ goesTo: linkedGuideResponse() }))

      const { response } = await choose({ guideId: 'guide-2', q: 'claim' })

      expect([response.statusCode, response.headers.location, chosen.isDone()]).toEqual([statusCodes.HTTP_STATUS_FOUND, `/guides/${GUIDE_ID}`, true])
    })

    test('asks for a guide when none is chosen', async () => {
      mockLink()
      mockTitles('claim')

      const { response, page } = await choose({ q: 'claim' })

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_BAD_REQUEST)
      expect(page.getByRole('link', { name: 'Select the guide this link should go to' })).toBeInTheDocument()
    })

    test('says why it is refused for a link a guide came from', async () => {
      nock(GUIDANCE_API_BASE_URL)
        .put(`/guides/${GUIDE_ID}/links/${LINK_ID}/choice`)
        .reply(statusCodes.HTTP_STATUS_CONFLICT, refusalResponse({ detail: 'A guide in the hub came from this link\'s document' }))
      mockLink()
      mockTitles('claim')

      const { response, page } = await choose({ guideId: 'guide-2', q: 'claim' })

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_CONFLICT)
      expect(page.getByRole('link', { name: 'A guide in the hub came from this link\'s Word document, so it goes there' })).toBeInTheDocument()
    })

    test('asks for another guide when the one chosen is no longer in the hub', async () => {
      nock(GUIDANCE_API_BASE_URL)
        .put(`/guides/${GUIDE_ID}/links/${LINK_ID}/choice`)
        .reply(statusCodes.HTTP_STATUS_UNPROCESSABLE_ENTITY, refusalResponse({ detail: 'No guide guide-2' }))
      mockLink()
      mockTitles('claim')

      const { response, page } = await choose({ guideId: 'guide-2', q: 'claim' })

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_UNPROCESSABLE_ENTITY)
      expect(page.getByRole('link', { name: 'The guide you chose is no longer in the hub. Choose another.' })).toBeInTheDocument()
    })

    test('says why it is refused, with no link, once the link goes to the guide that came from its document', async () => {
      nock(GUIDANCE_API_BASE_URL)
        .put(`/guides/${GUIDE_ID}/links/${LINK_ID}/choice`)
        .reply(statusCodes.HTTP_STATUS_CONFLICT, refusalResponse({ detail: 'A guide in the hub came from this link\'s document' }))
      mockLink(linkNowResponse({ goesTo: linkedGuideResponse({ because: 'source-link' }) }))

      const { page } = await choose({ guideId: 'guide-2', q: 'claim' })

      const summary = within(page.document.querySelector('.govuk-error-summary'))
      expect(summary.getByText('A guide in the hub came from this link\'s Word document, so it goes there')).toBeInTheDocument()
      expect(summary.queryByRole('link')).toBeNull()
    })

    test.each([
      ['no guide is found', () => mockTitles('claim', guideTitlesResponse({ items: [] }))],
      ['search cannot answer', () => nock(GUIDANCE_API_BASE_URL).get('/search/titles').query({ q: 'claim' }).reply(statusCodes.HTTP_STATUS_INTERNAL_SERVER_ERROR)]
    ])('asks for a guide from the search box when %s', async (_case, mockSearch) => {
      mockLink()
      mockSearch()

      const { page } = await choose({ q: 'claim' })

      const error = page.getByRole('link', { name: 'Select the guide this link should go to' })
      expect(page.document.querySelector(error.getAttribute('href'))).toBe(page.getByRole('searchbox', { name: 'Search for the guide it should go to' }))
    })

    test('says the error at the search box when no guide is found', async () => {
      mockLink()
      mockTitles('claim', guideTitlesResponse({ items: [] }))

      const { page } = await choose({ q: 'claim' })

      expect(page.getByRole('searchbox', { name: 'Search for the guide it should go to' }))
        .toHaveAccessibleDescription('Error: Select the guide this link should go to')
    })

    test('asks for a guide from the guides found', async () => {
      mockLink()
      mockTitles('claim')

      const { page } = await choose({ q: 'claim' })

      const error = page.getByRole('link', { name: 'Select the guide this link should go to' })
      expect(page.document.querySelector(error.getAttribute('href'))).toBe(page.getByRole('radio', { name: 'Claiming the SFI payment' }))
    })
  })

  describe('a choice made for it', () => {
    const CHOSEN = linkedGuideResponse()
    const MATCHED = linkedGuideResponse({ guideId: '0199b8a2-4c1e-7b3a-9d2f-6a1e3c5b7d93', title: 'The form\'s own guide', because: 'source-link' })

    test('says that a maintainer chose the guide it goes to', async () => {
      mockLink(linkNowResponse({ goesTo: CHOSEN }))
      mockTitles()

      const { page } = await linkPage()

      expect(rowsOf(page).slice(2, 4)).toEqual([
        ['Goes to', 'Fill in the claim form'],
        ['Why', 'A maintainer chose this guide']
      ])
    })

    test('says where the link would go without it, and why', async () => {
      mockLink(linkNowResponse({ goesTo: CHOSEN, matched: MATCHED }))
      mockTitles()

      const { page } = await linkPage()

      expect(rowsOf(page).at(-1)).toEqual(['Without this choice', 'The form\'s own guide, as a version of that guide came from this Word document'])
    })

    test('says that without it the link would go to its Word document, when no guide came from it', async () => {
      mockLink(linkNowResponse({ goesTo: CHOSEN }))
      mockTitles()

      const { page } = await linkPage()

      expect(rowsOf(page).at(-1)).toEqual(['Without this choice', 'The Claim Form.docx (opens in new tab), as nothing sends it to a guide in the hub'])
      expect(within(page.document.querySelector('.govuk-summary-list')).getByRole('link', { name: 'The Claim Form.docx (opens in new tab)' }))
        .toHaveAttribute('href', linkNowResponse().link)
    })

    test('can be removed, sending the link where it went without it', async () => {
      const removed = nock(GUIDANCE_API_BASE_URL)
        .delete(`/guides/${GUIDE_ID}/links/${LINK_ID}/choice`)
        .reply(statusCodes.HTTP_STATUS_OK, linkNowResponse())
      const cookie = await loginAsDevUser(server)

      const response = await postWithCrumb(server, { url: `${LINK_URL}/remove`, headers: { cookie } })

      expect([response.statusCode, response.headers.location, removed.isDone()]).toEqual([statusCodes.HTTP_STATUS_FOUND, LINK_URL, true])
    })

    test('has a button to remove it', async () => {
      mockLink(linkNowResponse({ goesTo: CHOSEN }))
      mockTitles()

      const { page } = await linkPage()

      const remove = page.getByRole('button', { name: 'Remove this choice' })
      expect(remove.closest('form')).toHaveAttribute('action', `${LINK_URL}/remove`)
      // A second click would find no choice to remove, and show Page not found.
      expect(remove).toHaveAttribute('data-prevent-double-click', 'true')
    })

    test('is not there to remove when none is made', async () => {
      mockLink()
      mockTitles()

      const { page } = await linkPage()

      expect(page.queryByRole('button', { name: 'Remove this choice' })).toBeNull()
    })
  })
})
