import { constants as statusCodes } from 'node:http2'

import nock from 'nock'

import { config } from '../../../../src/config/config.js'
import { createServer } from '../../../../src/server/server.js'
import { guidePageResponse, userResponse } from '../../../fixtures/guidance-api.js'
import { loginAsDevUser } from '../../helpers/login.js'
import { pageOf, sideNavOf } from '../../helpers/page.js'

describe('#loginController', () => {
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
    await server?.stop({ timeout: 0 })
  })

  describe('#loginAsDevUser', () => {
    describe('the sign-in cookie', () => {
      let signInCookie

      beforeAll(async () => {
        const { headers } = await server.inject({
          method: 'GET',
          url: '/login'
        })

        signInCookie = (headers['set-cookie'] ?? []).find((c) => c.startsWith('userSessionCookie='))
      })

      test('is SameSite=Lax so it survives the cross-site redirect from Entra', () => {
        expect(signInCookie).toMatch(/SameSite=Lax/i)
      })

      test('is HttpOnly', () => {
        expect(signInCookie).toMatch(/HttpOnly/i)
      })

      test('lasts for the configured auth cookie ttl', () => {
        expect(signInCookie).toMatch(
          new RegExp(`Max-Age=${config.get('session.auth.cookieTtl') / 1000}`, 'i')
        )
      })
    })

    test('Should establish a dev-session and redirect to /hub when hitting /login under the local provider', async () => {
      const callback = await server.inject({
        method: 'GET',
        url: '/login'
      })

      expect(callback.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(callback.headers.location).toBe('/hub')

      const cookie = (callback.headers['set-cookie'] ?? [])
        .map((c) => c.split(';')[0])
        .join('; ')
      expect(cookie).not.toBe('')

      nock(config.get('guidanceApi.baseUrl'))
        .get('/guides')
        .query(true)
        .reply(statusCodes.HTTP_STATUS_OK, guidePageResponse())

      // Confirms the dev-session profile was actually stored against the
      // session (not just that a cookie was set) - it flows through to the
      // side navigation on the next request.
      const { statusCode, payload } = await server.inject({
        method: 'GET',
        url: '/hub',
        headers: { cookie }
      })

      expect(statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(sideNavOf(pageOf(payload)).getByText('Dev User')).toHaveClass('app-side-nav__user-name')
    })

    test('signs the mock user in to the hub as a user of its own, apart from anyone signing in with Entra', async () => {
      const users = nock(config.get('guidanceApi.baseUrl'))
        .post('/users', { tenantId: 'local-development', objectId: 'dev-user-123', displayName: 'Dev User' })
        .reply(statusCodes.HTTP_STATUS_CREATED, userResponse())

      const { statusCode, headers } = await server.inject({ method: 'GET', url: '/login' })

      expect(statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(headers.location).toBe('/hub')
      expect(users.isDone()).toBe(true)
    })

    test('Should not expose the Entra callback under the local provider', async () => {
      const { statusCode } = await server.inject({
        method: 'POST',
        url: '/login/callback'
      })

      expect(statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
    })
  })

  describe('#logout', () => {
    test('Should end the session and redirect to / when authenticated', async () => {
      const cookie = await loginAsDevUser(server)

      const { statusCode, headers } = await server.inject({
        method: 'GET',
        url: '/logout',
        headers: { cookie }
      })

      expect(statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(headers.location).toBe('/')

      // Confirms the cached session was actually dropped, not just the
      // cookie cleared client-side - reusing the original cookie against a
      // protected route should now be treated as unauthenticated.
      const reuse = await server.inject({
        method: 'GET',
        url: '/hub',
        headers: { cookie }
      })

      expect(reuse.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(reuse.headers.location).toBe('/')
    })

    test('Should redirect to / without requiring a session when not authenticated', async () => {
      const { statusCode, headers } = await server.inject({
        method: 'GET',
        url: '/logout'
      })

      expect(statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(headers.location).toBe('/')
    })

    test('Should reset the form session when not authenticated', async () => {
      let reset

      server.ext('onPreHandler', (request, h) => {
        reset = vi.spyOn(request.yar, 'reset')

        return h.continue
      })

      await server.inject({ method: 'GET', url: '/logout' })

      expect(reset).toHaveBeenCalledTimes(1)
    })

    test('Should expire the sign-in cookie', async () => {
      const cookie = await loginAsDevUser(server)

      const { headers } = await server.inject({
        method: 'GET',
        url: '/logout',
        headers: { cookie }
      })

      const cleared = headers['set-cookie'].find((c) => c.startsWith('userSessionCookie='))

      expect(cleared).toMatch(/Max-Age=0/i)
    })

    test('Should expire a sign-in cookie whose session has gone', async () => {
      const cookie = await loginAsDevUser(server)

      await server.inject({ method: 'GET', url: '/logout', headers: { cookie } })

      const { headers } = await server.inject({
        method: 'GET',
        url: '/logout',
        headers: { cookie }
      })

      const cleared = headers['set-cookie'].find((c) => c.startsWith('userSessionCookie='))

      expect(cleared).toMatch(/Max-Age=0/i)
    })
  })
})
