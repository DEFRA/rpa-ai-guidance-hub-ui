import { randomUUID } from 'node:crypto'

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import Hapi from '@hapi/hapi'
import HapiCookie from '@hapi/cookie'
import nock from 'nock'

import { generateEntraJwt, getJwks } from '../../../../utils/oidc.js'

const { mockLoggerWarn, mockLoggerError } = vi.hoisted(() => ({
  mockLoggerWarn: vi.fn(),
  mockLoggerError: vi.fn()
}))

vi.mock('../../../../../src/infra/logging/logger.js', () => ({
  createLogger: () => ({
    info: vi.fn(),
    warn: mockLoggerWarn,
    error: mockLoggerError
  })
}))

const originalEnv = { ...process.env }

// Not a real credential - a deliberately-obvious placeholder for the Entra
// tenant/client IDs and client secret.
const ENTRA_TEST_FIXTURE_VALUE = 'not-a-real-value-used-only-in-tests'

/**
 * Boots a minimal Hapi server with the real `auth` plugin registered -
 * enough to observe what it sets up for the currently configured
 * `AUTH_PROVIDER`, without exercising a real request.
 */
async function buildServer () {
  const { auth } = await import('../../../../../src/server/plugins/auth/auth.js')

  const server = Hapi.server()

  await server.register(HapiCookie)
  await server.register(auth)

  return server
}

/**
 * Boots a real Hapi server with the 'session' auth strategy wired up exactly
 * as it is in the app (auth plugin plus a real cache engine), plus two
 * throwaway routes so `_validateSessionToken` can be exercised end-to-end
 * via `server.inject` rather than exported and unit tested directly.
 */
async function buildServerWithSession () {
  const { auth } = await import('../../../../../src/server/plugins/auth/auth.js')
  const { getCacheEngine } = await import('../../../../../src/server/plugins/session-cache/cache-engine.js')
  const { config } = await import('../../../../../src/config/config.js')

  const server = Hapi.server({
    cache: [
      {
        name: config.get('session.cache.name'),
        engine: getCacheEngine(config.get('session.cache.engine'))
      }
    ]
  })

  server.app.cache = server.cache({
    cache: config.get('session.cache.name'),
    segment: 'auth-session',
    expiresIn: config.get('session.auth.cacheTtl')
  })

  await server.register(HapiCookie)
  await server.register(auth)

  // Mimics the relevant part of the real `/login/callback` handler (see
  // `pages/login/controller.js`) closely enough to populate a real session,
  // without pulling in the whole login page/router just to authenticate a
  // test request. Omitting `token` reproduces a cookieAuth cookie that has
  // outlived its cached session data (e.g. the cache entry expired or was
  // evicted independently of the cookie).
  server.route({
    method: 'GET',
    path: '/test-login',
    options: { auth: false },
    handler: async (request) => {
      const sessionId = randomUUID()

      if (request.query.token) {
        const roles = request.query.roles ? request.query.roles.split(',') : []
        // `legacy` stores a profile from before roles were added: no roles key.
        const profile = request.query.legacy ? { id: 'user-123' } : { id: 'user-123', roles }
        await request.server.app.cache.set(`auth-session:${sessionId}`, {
          token: request.query.token,
          refreshToken: request.query.refreshToken,
          profile
        })
      }

      request.cookieAuth.set({ sessionId })

      return 'ok'
    }
  })

  server.route({
    method: 'GET',
    path: '/protected',
    options: { auth: 'session' },
    handler: (request) => request.auth.credentials
  })

  server.route({
    method: 'GET',
    path: '/editor-only',
    options: {
      auth: {
        strategy: 'session',
        scope: ['Hub.Editor']
      }
    },
    handler: () => ({ status: 'editor-access-granted' })
  })

  server.route({
    method: 'GET',
    path: '/viewer-only',
    options: {
      auth: {
        strategy: 'session',
        scope: ['Hub.Viewer']
      }
    },
    handler: () => ({ status: 'viewer-access-granted' })
  })

  await server.initialize()

  return server
}

/**
 * Logs in to a `buildServerWithSession` server and returns a `Cookie` header
 * value carrying the authenticated session, for use in a subsequent
 * `server.inject` call. Pass `{ token: null }` or omit `token` to set the cookieAuth cookie without a
 * corresponding cached session.
 *
 * @param {import('@hapi/hapi').Server} server
 * @param {object} [overrides]
 * @param {string} [overrides.token]
 * @param {string} [overrides.refreshToken]
 * @param {string[]|string} [overrides.roles]
 * @returns {Promise<string>}
 */
async function loginWithToken (server, { token, refreshToken, roles } = {}) {
  const params = new URLSearchParams()

  if (token) {
    params.append('token', token)
  }

  if (refreshToken) {
    params.append('refreshToken', refreshToken)
  }

  if (roles) {
    params.append('roles', Array.isArray(roles) ? roles.join(',') : roles)
  }

  const query = params.size ? `?${params.toString()}` : ''

  const response = await server.inject({
    method: 'GET',
    url: `/test-login${query}`
  })

  return (response.headers['set-cookie'] ?? [])
    .map((cookie) => cookie.split(';')[0])
    .join('; ')
}

function mockRefreshJwks () {
  return nock('https://login.microsoftonline.com')
    .get(`/${ENTRA_TEST_FIXTURE_VALUE}/discovery/v2.0/keys`)
    .reply(200, getJwks())
}

describe('#auth', () => {
  afterEach(() => {
    process.env = { ...originalEnv }
    vi.resetModules()
  })

  describe('When AUTH_PROVIDER is "local"', () => {
    beforeEach(() => {
      process.env.AUTH_PROVIDER = 'local'
      vi.resetModules()
    })

    test('Should not register the OIDC state cookie', async () => {
      const server = await buildServer()

      expect(server.states.cookies['entra-oidc']).toBeUndefined()
    })
  })

  describe('When AUTH_PROVIDER is "entra"', () => {
    beforeEach(() => {
      process.env.AUTH_PROVIDER = 'entra'
      process.env.ENTRA_TENANT_ID = ENTRA_TEST_FIXTURE_VALUE
      process.env.ENTRA_CLIENT_ID = ENTRA_TEST_FIXTURE_VALUE
      process.env.ENTRA_CLIENT_SECRET = ENTRA_TEST_FIXTURE_VALUE
      process.env.ENTRA_REDIRECT_HOST = 'http://localhost:3000'
      vi.resetModules()
    })

    test('Should register the OIDC state cookie as Secure and SameSite=None, so the form_post callback carries it', async () => {
      const server = await buildServer()

      expect(server.states.cookies['entra-oidc']).toMatchObject({
        encoding: 'iron',
        path: '/login/callback',
        isHttpOnly: true,
        isSecure: true,
        isSameSite: 'None'
      })
    })

    test('Should keep the OIDC state cookie Secure over plain HTTP localhost, where SESSION_COOKIE_SECURE is false', async () => {
      process.env.SESSION_COOKIE_SECURE = 'false'
      vi.resetModules()

      const server = await buildServer()

      expect(server.states.cookies['entra-oidc']).toMatchObject({
        isSecure: true,
        isSameSite: 'None'
      })
    })
  })

  describe('when session auth strategy is used', () => {
    let server

    beforeEach(async () => {
      server = await buildServerWithSession()
    })

    afterEach(async () => {
      await server.stop({ timeout: 0 })
    })

    test('Should redirect to / when the request has no session', async () => {
      const { statusCode, headers } = await server.inject({
        method: 'GET',
        url: '/protected'
      })

      expect(statusCode).toBe(302)
      expect(headers.location).toBe('/')
    })

    test('Should redirect to / when the session cookie is valid but has no stored userAuth', async () => {
      const cookie = await loginWithToken(server)

      const { statusCode, headers } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(302)
      expect(headers.location).toBe('/')
    })

    test('Should authenticate the request when the session holds a non-expired token', async () => {
      const token = generateEntraJwt()
      const cookie = await loginWithToken(server, { token })

      const { statusCode, result } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(200)
      expect(result).toMatchObject({
        token,
        profile: { id: 'user-123' },
        sessionId: expect.any(String)
      })
    })

    test('Should redirect to / and log when the session token has expired and refresh tokens are disabled', async () => {
      const expiredToken = generateEntraJwt({ exp: Math.floor(Date.now() / 1000) - 3600 })
      const cookie = await loginWithToken(server, { token: expiredToken })

      const { statusCode, headers } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(302)
      expect(headers.location).toBe('/')
      expect(mockLoggerWarn).toHaveBeenCalledWith(
        expect.objectContaining({ event: expect.objectContaining({ type: 'entra_token_expired' }) }),
        'Session token invalid and cannot be refreshed'
      )
    })
  })

  describe('when the auth cookie ttl has passed', () => {
    let server

    beforeEach(async () => {
      process.env.SESSION_AUTH_COOKIE_TTL = '1000'
      vi.resetModules()
      server = await buildServerWithSession()
    })

    afterEach(async () => {
      vi.useRealTimers()
      await server.stop({ timeout: 0 })
    })

    test('Should reject a replayed cookie while the cache and token are still valid', async () => {
      const cookie = await loginWithToken(server, { token: generateEntraJwt() })

      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 1500 })

      const { statusCode, headers } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(302)
      expect(headers.location).toBe('/')
    })

    test('Should accept the cookie before the ttl', async () => {
      const cookie = await loginWithToken(server, { token: generateEntraJwt() })

      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 500 })

      const { statusCode } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(200)
    })
  })

  describe('when session auth strategy is used with ENTRA_USE_REFRESH_TOKENS overridden to true', () => {
    let server

    beforeEach(async () => {
      process.env.ENTRA_USE_REFRESH_TOKENS = 'true'
      process.env.ENTRA_TENANT_ID = ENTRA_TEST_FIXTURE_VALUE
      process.env.ENTRA_CLIENT_ID = ENTRA_TEST_FIXTURE_VALUE
      process.env.ENTRA_CLIENT_SECRET = ENTRA_TEST_FIXTURE_VALUE
      vi.resetModules()

      server = await buildServerWithSession()
    })

    afterEach(async () => {
      await server.stop({ timeout: 0 })
      nock.cleanAll()
    })

    test('Should refresh the expired session token and authenticate the request', async () => {
      const expiredToken = generateEntraJwt({ exp: Math.floor(Date.now() / 1000) - 3600 })
      const cookie = await loginWithToken(server, { token: expiredToken, refreshToken: 'old-refresh-token' })

      const refreshScope = nock('https://login.microsoftonline.com')
        .post(`/${ENTRA_TEST_FIXTURE_VALUE}/oauth2/v2.0/token`, (body) => {
          const params = new URLSearchParams(body)

          return params.get('client_id') === ENTRA_TEST_FIXTURE_VALUE &&
            params.get('client_secret') === ENTRA_TEST_FIXTURE_VALUE &&
            params.get('grant_type') === 'refresh_token' &&
            params.get('scope') === 'User.Read openid profile email offline_access' &&
            params.get('refresh_token') === 'old-refresh-token'
        })
        .reply(200, { access_token: 'new-access-token', refresh_token: 'new-refresh-token', id_token: generateEntraJwt({ oid: 'user-123', roles: ['Hub.Viewer'] }) })
      mockRefreshJwks()

      const { statusCode, result } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(200)
      expect(result).toMatchObject({
        token: 'new-access-token',
        refreshToken: 'new-refresh-token',
        profile: { id: 'user-123' },
        sessionId: expect.any(String)
      })
      expect(refreshScope.isDone()).toBe(true)
    })

    test('Should preserve the old refresh token when the refresh response omits it', async () => {
      const expiredToken = generateEntraJwt({ exp: Math.floor(Date.now() / 1000) - 3600 })
      const cookie = await loginWithToken(server, { token: expiredToken, refreshToken: 'old-refresh-token' })

      const refreshScope = nock('https://login.microsoftonline.com')
        .post(`/${ENTRA_TEST_FIXTURE_VALUE}/oauth2/v2.0/token`, (body) => {
          const params = new URLSearchParams(body)

          return params.get('grant_type') === 'refresh_token' &&
            params.get('refresh_token') === 'old-refresh-token'
        })
        .reply(200, { access_token: 'new-access-token', id_token: generateEntraJwt({ oid: 'user-123' }) })
      mockRefreshJwks()

      const { statusCode, result } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(200)
      expect(result).toMatchObject({
        token: 'new-access-token',
        refreshToken: 'old-refresh-token',
        profile: { id: 'user-123' },
        sessionId: expect.any(String)
      })
      expect(refreshScope.isDone()).toBe(true)
    })

    test('Should drop roles removed from the refreshed id_token', async () => {
      const expiredToken = generateEntraJwt({ exp: Math.floor(Date.now() / 1000) - 3600 })
      const cookie = await loginWithToken(server, {
        token: expiredToken,
        refreshToken: 'old-refresh-token',
        roles: ['Hub.Editor', 'Hub.Viewer']
      })

      nock('https://login.microsoftonline.com')
        .post(`/${ENTRA_TEST_FIXTURE_VALUE}/oauth2/v2.0/token`)
        .reply(200, {
          access_token: generateEntraJwt(),
          id_token: generateEntraJwt({ oid: 'user-123', roles: ['Hub.Viewer'] })
        })
      mockRefreshJwks()

      const editor = await server.inject({ method: 'GET', url: '/editor-only', headers: { cookie } })
      const viewer = await server.inject({ method: 'GET', url: '/viewer-only', headers: { cookie } })

      expect(editor.statusCode).toBe(403)
      expect(viewer.statusCode).toBe(200)
    })

    test('Should redirect to / when the refresh response has no id_token', async () => {
      const expiredToken = generateEntraJwt({ exp: Math.floor(Date.now() / 1000) - 3600 })
      const cookie = await loginWithToken(server, { token: expiredToken, refreshToken: 'old-refresh-token', roles: ['Hub.Editor'] })

      nock('https://login.microsoftonline.com')
        .post(`/${ENTRA_TEST_FIXTURE_VALUE}/oauth2/v2.0/token`)
        .reply(200, { access_token: 'new-access-token' })

      const { statusCode, headers } = await server.inject({ method: 'GET', url: '/editor-only', headers: { cookie } })

      expect(statusCode).toBe(302)
      expect(headers.location).toBe('/')
      expect(mockLoggerWarn).toHaveBeenCalledWith(
        { event: { type: 'entra_refresh_no_id_token', outcome: 'failure' } },
        'Refresh response has no id_token; cannot refresh roles'
      )
    })

    test('Should redirect to / when the refreshed id_token fails verification', async () => {
      const expiredToken = generateEntraJwt({ exp: Math.floor(Date.now() / 1000) - 3600 })
      const cookie = await loginWithToken(server, { token: expiredToken, refreshToken: 'old-refresh-token' })

      nock('https://login.microsoftonline.com')
        .post(`/${ENTRA_TEST_FIXTURE_VALUE}/oauth2/v2.0/token`)
        .reply(200, { access_token: 'new-access-token', id_token: generateEntraJwt({ oid: 'user-123', aud: 'other-client' }) })
      mockRefreshJwks()

      const { statusCode } = await server.inject({ method: 'GET', url: '/protected', headers: { cookie } })

      expect(statusCode).toBe(302)
      expect(mockLoggerWarn).toHaveBeenCalledWith(
        {
          event: { type: 'entra_refresh_id_token_invalid', outcome: 'failure' },
          error: expect.objectContaining({ message: expect.stringContaining('aud'), type: expect.any(String) })
        },
        'Refreshed id_token could not be verified'
      )
    })

    test('Should redirect to / when refreshing the expired session token fails', async () => {
      const expiredToken = generateEntraJwt({ exp: Math.floor(Date.now() / 1000) - 3600 })
      const cookie = await loginWithToken(server, { token: expiredToken, refreshToken: 'old-refresh-token' })

      nock('https://login.microsoftonline.com')
        .post(`/${ENTRA_TEST_FIXTURE_VALUE}/oauth2/v2.0/token`)
        .reply(400, { error: 'invalid_grant' })

      const { statusCode, headers } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(302)
      expect(headers.location).toBe('/')
      expect(mockLoggerWarn).toHaveBeenCalledWith(
        {
          event: { type: 'entra_refresh_rejected', outcome: 'failure' },
          error: expect.objectContaining({ code: 'invalid_grant', message: expect.any(String) })
        },
        'Refresh token rejected'
      )
    })

    test('Should redirect to / when Entra requires interaction to refresh', async () => {
      const expiredToken = generateEntraJwt({ exp: Math.floor(Date.now() / 1000) - 3600 })
      const cookie = await loginWithToken(server, { token: expiredToken, refreshToken: 'old-refresh-token' })

      nock('https://login.microsoftonline.com')
        .post(`/${ENTRA_TEST_FIXTURE_VALUE}/oauth2/v2.0/token`)
        .reply(400, { error: 'interaction_required', error_description: 'AADSTS50076: MFA required' })

      const { statusCode, headers } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(302)
      expect(headers.location).toBe('/')
      expect(mockLoggerWarn).toHaveBeenCalledWith(
        {
          event: { type: 'entra_refresh_rejected', outcome: 'failure' },
          error: expect.objectContaining({ code: 'interaction_required', message: expect.any(String) })
        },
        'Refresh token rejected'
      )
    })

    test('Should redirect to / when the token endpoint is unavailable', async () => {
      const expiredToken = generateEntraJwt({ exp: Math.floor(Date.now() / 1000) - 3600 })
      const cookie = await loginWithToken(server, { token: expiredToken, refreshToken: 'old-refresh-token' })

      nock('https://login.microsoftonline.com')
        .post(`/${ENTRA_TEST_FIXTURE_VALUE}/oauth2/v2.0/token`)
        .reply(502, 'Bad Gateway')

      const { statusCode, headers } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(302)
      expect(headers.location).toBe('/')
      expect(mockLoggerError).toHaveBeenCalledWith(
        {
          event: { type: 'entra_refresh_failed', outcome: 'failure' },
          error: expect.objectContaining({ message: expect.any(String), stack_trace: expect.any(String) })
        },
        'Token refresh failed'
      )
    })

    test('Should redirect to / without calling the token endpoint when the session has no refresh token', async () => {
      const expiredToken = generateEntraJwt({ exp: Math.floor(Date.now() / 1000) - 3600 })
      const cookie = await loginWithToken(server, { token: expiredToken })

      const refreshScope = nock('https://login.microsoftonline.com')
        .post(`/${ENTRA_TEST_FIXTURE_VALUE}/oauth2/v2.0/token`)
        .reply(200, { access_token: 'new-access-token', refresh_token: 'new-refresh-token' })

      const { statusCode, headers } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(302)
      expect(headers.location).toBe('/')
      expect(refreshScope.isDone()).toBe(false)
      expect(mockLoggerWarn).toHaveBeenCalledWith(
        expect.objectContaining({ event: expect.objectContaining({ type: 'entra_token_expired' }) }),
        'Session token invalid and cannot be refreshed'
      )
    })

    test('Should not attempt to refresh a session token that has not expired', async () => {
      const token = generateEntraJwt()
      const cookie = await loginWithToken(server, { token, refreshToken: 'old-refresh-token' })

      const refreshScope = nock('https://login.microsoftonline.com')
        .post(`/${ENTRA_TEST_FIXTURE_VALUE}/oauth2/v2.0/token`)
        .reply(200, { access_token: 'new-access-token', refresh_token: 'new-refresh-token' })

      const { statusCode, result } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(200)
      expect(result.token).toBe(token)
      expect(refreshScope.isDone()).toBe(false)
    })
  })

  // ENTRA_USE_REFRESH_TOKENS is an Entra-only concern, but nothing stops it
  // being left set while AUTH_PROVIDER is 'local'. Local sessions carry no
  // refresh token (and no tenant/client to spend it against), so the refresh
  // path must not run for them.
  describe('when AUTH_PROVIDER is "local" and ENTRA_USE_REFRESH_TOKENS is true', () => {
    let server

    beforeEach(async () => {
      process.env.AUTH_PROVIDER = 'local'
      process.env.ENTRA_USE_REFRESH_TOKENS = 'true'
      delete process.env.ENTRA_TENANT_ID
      delete process.env.ENTRA_CLIENT_ID
      delete process.env.ENTRA_CLIENT_SECRET
      vi.resetModules()

      nock.disableNetConnect()

      server = await buildServerWithSession()
    })

    afterEach(async () => {
      await server.stop({ timeout: 0 })
      nock.cleanAll()
      nock.enableNetConnect()
    })

    test('Should redirect to / without any outbound request when the session token has expired', async () => {
      const expiredToken = generateEntraJwt({ exp: Math.floor(Date.now() / 1000) - 3600 })
      const cookie = await loginWithToken(server, { token: expiredToken })

      const requests = []

      const onNoMatch = (request) => requests.push(request)
      nock.emitter.on('no match', onNoMatch)

      try {
        const { statusCode, headers } = await server.inject({
          method: 'GET',
          url: '/protected',
          headers: { cookie }
        })

        expect(statusCode).toBe(302)
        expect(headers.location).toBe('/')
        expect(requests).toHaveLength(0)
      } finally {
        nock.emitter.removeListener('no match', onNoMatch)
      }
    })
  })

  describe('User role and scope exposure', () => {
    let server

    beforeEach(async () => {
      process.env.AUTH_PROVIDER = 'local'
      vi.resetModules()
      nock.disableNetConnect()
      server = await buildServerWithSession()
    })

    afterEach(async () => {
      await server.stop({ timeout: 0 })
      nock.cleanAll()
      nock.enableNetConnect()
    })

    test('exposes roles and scope on credentials when roles are present', async () => {
      const token = generateEntraJwt()
      const cookie = await loginWithToken(server, { token, roles: ['Hub.Editor', 'Hub.Viewer'] })

      const { statusCode, result } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(200)
      expect(result.roles).toEqual(['Hub.Viewer', 'Hub.Editor'])
      expect(result.scope).toEqual(['Hub.Viewer', 'Hub.Editor'])
      expect(result.profile.roles).toEqual(['Hub.Viewer', 'Hub.Editor'])
    })

    test('exposes only the roles the hub knows, in its order', async () => {
      const token = generateEntraJwt()
      const cookie = await loginWithToken(server, { token, roles: ['Hub.Admin', 'Hub.Other', 'Hub.Editor', 'Hub.Viewer'] })

      const { result } = await server.inject({ method: 'GET', url: '/protected', headers: { cookie } })

      expect(result.roles).toEqual(['Hub.Viewer', 'Hub.Editor', 'Hub.Admin'])
      expect(result.scope).toEqual(['Hub.Viewer', 'Hub.Editor', 'Hub.Admin'])
      expect(result.profile.roles).toEqual(['Hub.Viewer', 'Hub.Editor', 'Hub.Admin'])
    })

    test('exposes empty roles and scope for a user with no roles', async () => {
      const token = generateEntraJwt()
      const cookie = await loginWithToken(server, { token })

      const { statusCode, result } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(200)
      expect(result.roles).toEqual([])
      expect(result.scope).toEqual([])
    })

    test('treats a session stored before roles were added as having no roles', async () => {
      const token = generateEntraJwt()
      const response = await server.inject({ method: 'GET', url: `/test-login?token=${token}&legacy=true` })
      const cookie = response.headers['set-cookie'].map((c) => c.split(';')[0]).join('; ')

      const { statusCode, result } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie }
      })

      expect(statusCode).toBe(200)
      expect(result.roles).toEqual([])
      expect(result.scope).toEqual([])
      expect(result.profile.roles).toEqual([])
    })

    test('enforces route scope auth for Hub.Editor and Hub.Viewer', async () => {
      const token = generateEntraJwt()

      // User with Editor only
      const editorCookie = await loginWithToken(server, { token, roles: ['Hub.Editor'] })
      const editorOnEditor = await server.inject({ method: 'GET', url: '/editor-only', headers: { cookie: editorCookie } })
      const editorOnViewer = await server.inject({ method: 'GET', url: '/viewer-only', headers: { cookie: editorCookie } })

      expect(editorOnEditor.statusCode).toBe(200)
      expect(editorOnViewer.statusCode).toBe(403)

      // User with Viewer only
      const viewerCookie = await loginWithToken(server, { token, roles: ['Hub.Viewer'] })
      const viewerOnEditor = await server.inject({ method: 'GET', url: '/editor-only', headers: { cookie: viewerCookie } })
      const viewerOnViewer = await server.inject({ method: 'GET', url: '/viewer-only', headers: { cookie: viewerCookie } })

      expect(viewerOnEditor.statusCode).toBe(403)
      expect(viewerOnViewer.statusCode).toBe(200)

      // User with Both roles
      const bothCookie = await loginWithToken(server, { token, roles: ['Hub.Editor', 'Hub.Viewer'] })
      const bothOnEditor = await server.inject({ method: 'GET', url: '/editor-only', headers: { cookie: bothCookie } })
      const bothOnViewer = await server.inject({ method: 'GET', url: '/viewer-only', headers: { cookie: bothCookie } })

      expect(bothOnEditor.statusCode).toBe(200)
      expect(bothOnViewer.statusCode).toBe(200)

      // User with Neither role
      const neitherCookie = await loginWithToken(server, { token, roles: [] })
      const neitherOnEditor = await server.inject({ method: 'GET', url: '/editor-only', headers: { cookie: neitherCookie } })
      const neitherOnViewer = await server.inject({ method: 'GET', url: '/viewer-only', headers: { cookie: neitherCookie } })

      expect(neitherOnEditor.statusCode).toBe(403)
      expect(neitherOnViewer.statusCode).toBe(403)
    })
  })
})
