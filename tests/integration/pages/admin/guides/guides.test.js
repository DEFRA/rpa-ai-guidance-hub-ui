import { constants as statusCodes } from 'node:http2'

import nock from 'nock'

import { config } from '../../../../../src/config/config.js'
import { createServer } from '../../../../../src/server/server.js'
import { findTheUserInTheApi } from '../../../helpers/admin-api.js'
import { loginAsDevUser } from '../../../helpers/login.js'
import { pageOf, sideNavOf } from '../../../helpers/page.js'

const GUIDE_MANAGEMENT_URL = '/admin/guides'

describe('Guide management page', () => {
  const originalFlag = config.get('featureFlags.guideManagement')

  let server
  let cookie

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop()
  })

  beforeEach(async () => {
    vi.stubEnv('DEV_USER_ROLES', 'Hub.Viewer,Hub.Admin')
    findTheUserInTheApi()

    cookie = await loginAsDevUser(server)
  })

  afterEach(() => {
    config.set('featureFlags.guideManagement', originalFlag)
    vi.unstubAllEnvs()
    nock.cleanAll()
  })

  async function getPage (url) {
    const response = await server.inject({
      method: 'GET',
      url,
      headers: { cookie }
    })

    return { response, page: pageOf(response.payload) }
  }

  describe('with guide management on', () => {
    beforeEach(() => {
      config.set('featureFlags.guideManagement', true)
    })

    test('offers only the bulk upload', async () => {
      const { response, page } = await getPage(GUIDE_MANAGEMENT_URL)

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(page.getByRole('heading', { level: 1 }))
        .toHaveTextContent('Guide management')

      const options = page.getAllByRole('heading', { level: 2 })
        .filter((heading) => heading.closest('main'))
      expect(options).toHaveLength(1)
      expect(page.getByRole('link', { name: 'Upload guides in bulk' }))
        .toHaveAttribute('href', '/admin/guides/upload')
    })

    test('is current in the side navigation', async () => {
      const { page } = await getPage(GUIDE_MANAGEMENT_URL)

      const nav = sideNavOf(page)
      expect(nav.getByRole('link', { name: 'Guide management' }))
        .toHaveAttribute('aria-current', 'page')
      expect(nav.getByRole('link', { name: 'Index management' }))
        .not.toHaveAttribute('aria-current')
    })

    test('is linked from other pages', async () => {
      const { page } = await getPage('/admin/search-index')

      const link = sideNavOf(page).getByRole('link', { name: 'Guide management' })
      expect(link).toHaveAttribute('href', GUIDE_MANAGEMENT_URL)
      expect(link).not.toHaveAttribute('aria-current')
    })
  })

  describe('with guide management off', () => {
    beforeEach(() => {
      config.set('featureFlags.guideManagement', false)
    })

    test('is not found', async () => {
      const { response, page } = await getPage(GUIDE_MANAGEMENT_URL)

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
      expect(page.getByText('Page not found')).toBeInTheDocument()
    })

    test('is not in the side navigation', async () => {
      const { page } = await getPage('/admin/search-index')

      const nav = sideNavOf(page)
      expect(nav.getByRole('link', { name: 'Index management' })).toBeInTheDocument()
      expect(nav.queryByRole('link', { name: 'Guide management' }))
        .not.toBeInTheDocument()
    })
  })
})
