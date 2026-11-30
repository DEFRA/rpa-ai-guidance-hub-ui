import { constants as statusCodes } from 'node:http2'

import { within } from '@testing-library/dom'
import nock from 'nock'

import { config } from '../../../../../src/config/config.js'
import { createServer } from '../../../../../src/server/server.js'
import { linkNowResponse, refusalResponse } from '../../../../fixtures/guidance-api.js'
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

  async function linkPage () {
    const cookie = await loginAsDevUser(server)
    const response = await server.inject({ method: 'GET', url: LINK_URL, headers: { cookie } })

    return { response, page: pageOf(response.payload) }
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
    mockLink(linkNowResponse({ goesTo: { guideId: 'guide-2', title: 'Fill in the claim form', because: 'source-link' } }))

    const { page } = await linkPage()

    expect(rowsOf(page).slice(2)).toEqual([
      ['Goes to', 'Fill in the claim form'],
      ['Why', 'A version of that guide came from this Word document']
    ])
    expect(page.getByRole('link', { name: 'Fill in the claim form' })).toHaveAttribute('href', '/guides/guide-2')
  })

  test('says in lower case that a guide came from a document known by its ID', async () => {
    mockLink(linkNowResponse({ kind: 'document-id', fileName: null, goesTo: { guideId: 'guide-2', title: 'Fill in the claim form', because: 'source-link' } }))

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
})
