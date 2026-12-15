import { constants as statusCodes } from 'node:http2'

import { within } from '@testing-library/dom'
import nock from 'nock'

import { guidePageResponse } from '../../../fixtures/guidance-api.js'
import { generateEntraJwt, getJwks } from '../../../utils/oidc.js'
import { pageOf, sideNavOf } from '../../helpers/page.js'

const ENTRA_HOST = 'https://login.microsoftonline.com'
const TENANT_PATH = '/fake-tenant-id'
const USER_OID = '00000000-0000-0000-0000-000000000123'

function cookieHeader (response) {
  return (response.headers['set-cookie'] ?? [])
    .map((cookie) => cookie.split(';')[0])
    .join('; ')
}

function postCallback (server, { cookie, params }) {
  return server.inject({
    method: 'POST',
    url: '/login/callback',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie },
    payload: new URLSearchParams(params).toString()
  })
}

describe('#loginController under the entra provider', () => {
  let server
  let config

  beforeAll(async () => {
    vi.stubEnv('AUTH_PROVIDER', 'entra')
    vi.resetModules()

    const { createServer } = await import('../../../../src/server/server.js')

    ;({ config } = await import('../../../../src/config/config.js'))

    server = await createServer()
    await server.initialize()
    nock.disableNetConnect()
  })

  afterEach(() => {
    nock.cleanAll()
  })

  afterAll(async () => {
    nock.enableNetConnect()
    await server?.stop({ timeout: 0 })
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  describe('a successful sign-in', () => {
    test('Should redirect to /hub, where the new session is accepted and the Entra profile is shown', async () => {
      const login = await server.inject({ method: 'GET', url: '/login' })
      const authorizeUrl = new URL(login.headers.location)
      const state = authorizeUrl.searchParams.get('state')
      const nonce = authorizeUrl.searchParams.get('nonce')

      nock(ENTRA_HOST)
        .post(`${TENANT_PATH}/oauth2/v2.0/token`)
        .reply(statusCodes.HTTP_STATUS_OK, {
          access_token: generateEntraJwt(),
          refresh_token: 'refresh-token',
          id_token: generateEntraJwt({ nonce, oid: USER_OID, roles: ['Hub.Viewer'] })
        })
      nock(ENTRA_HOST)
        .get(`${TENANT_PATH}/discovery/v2.0/keys`)
        .reply(statusCodes.HTTP_STATUS_OK, getJwks())

      const callback = await postCallback(server, {
        cookie: cookieHeader(login),
        params: { code: 'auth-code', state }
      })

      expect(callback.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(callback.headers.location).toBe('/hub')

      nock(config.get('guidanceApi.baseUrl'))
        .get('/guides')
        .query(true)
        .reply(statusCodes.HTTP_STATUS_OK, guidePageResponse())

      const hub = await server.inject({
        method: 'GET',
        url: '/hub',
        headers: { cookie: cookieHeader(callback) }
      })

      expect(hub.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(sideNavOf(pageOf(hub.payload)).getByText('Test User')).toHaveClass('app-side-nav__user-name')
    })

    test.each([
      ['Editor role only', ['Hub.Editor']],
      ['neither role', []]
    ])('accepts sign-in but confines a user with %s to the access-denied page', async (_desc, roles) => {
      const login = await server.inject({ method: 'GET', url: '/login' })
      const authorizeUrl = new URL(login.headers.location)
      const state = authorizeUrl.searchParams.get('state')
      const nonce = authorizeUrl.searchParams.get('nonce')

      nock(ENTRA_HOST)
        .post(`${TENANT_PATH}/oauth2/v2.0/token`)
        .reply(statusCodes.HTTP_STATUS_OK, {
          access_token: generateEntraJwt(),
          refresh_token: 'refresh-token',
          id_token: generateEntraJwt({ nonce, oid: USER_OID, roles })
        })
      nock(ENTRA_HOST)
        .get(`${TENANT_PATH}/discovery/v2.0/keys`)
        .reply(statusCodes.HTTP_STATUS_OK, getJwks())

      const callback = await postCallback(server, {
        cookie: cookieHeader(login),
        params: { code: 'auth-code', state }
      })
      const cookie = cookieHeader(callback)

      const hub = await server.inject({ method: 'GET', url: '/hub', headers: { cookie } })
      expect(hub.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(hub.headers.location).toBe('/access-denied')

      const denied = await server.inject({ method: 'GET', url: '/access-denied', headers: { cookie } })
      expect(denied.statusCode).toBe(statusCodes.HTTP_STATUS_FORBIDDEN)
      expect(within(pageOf(denied.payload).document.body).queryByRole('navigation', { name: 'Guidance hub' })).not.toBeInTheDocument()
    })

    test.each([
      ['Viewer role', ['Hub.Viewer'], 'Viewer'],
      ['both roles', ['Hub.Editor', 'Hub.Viewer'], 'Viewer, Maintainer']
    ])('accepts sign-in and enriches session for user with %s', async (_desc, roles, caption) => {
      const login = await server.inject({ method: 'GET', url: '/login' })
      const authorizeUrl = new URL(login.headers.location)
      const state = authorizeUrl.searchParams.get('state')
      const nonce = authorizeUrl.searchParams.get('nonce')

      nock(ENTRA_HOST)
        .post(`${TENANT_PATH}/oauth2/v2.0/token`)
        .reply(statusCodes.HTTP_STATUS_OK, {
          access_token: generateEntraJwt(),
          refresh_token: 'refresh-token',
          id_token: generateEntraJwt({ nonce, oid: USER_OID, roles })
        })
      nock(ENTRA_HOST)
        .get(`${TENANT_PATH}/discovery/v2.0/keys`)
        .reply(statusCodes.HTTP_STATUS_OK, getJwks())

      const callback = await postCallback(server, {
        cookie: cookieHeader(login),
        params: { code: 'auth-code', state }
      })

      expect(callback.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(callback.headers.location).toBe('/hub')

      nock(config.get('guidanceApi.baseUrl'))
        .get('/guides')
        .query(true)
        .reply(statusCodes.HTTP_STATUS_OK, guidePageResponse())

      const hub = await server.inject({
        method: 'GET',
        url: '/hub',
        headers: { cookie: cookieHeader(callback) }
      })

      const page = pageOf(hub.payload)
      expect(hub.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(sideNavOf(page).getByText('Test User')).toHaveClass('app-side-nav__user-name')

      if (caption) {
        expect(sideNavOf(page).getByText(caption)).toHaveClass('app-side-nav__user-roles')
      } else {
        expect(page.document.querySelector('.app-side-nav__user-roles')).not.toBeInTheDocument()
      }
    })
  })

  describe('logging out', () => {
    test('sends the browser to Entra to end its single sign-on session', async () => {
      const { statusCode, headers } = await server.inject({ method: 'GET', url: '/logout' })

      expect(statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(headers.location).toBe(
        `${ENTRA_HOST}${TENANT_PATH}/oauth2/v2.0/logout?post_logout_redirect_uri=${encodeURIComponent('http://localhost:3000/')}`
      )
    })
  })
})
