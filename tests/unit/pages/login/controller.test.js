import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import Hapi from '@hapi/hapi'
import HapiCookie from '@hapi/cookie'
import nock from 'nock'

import { ENTRA_TEST_KID, generateEntraJwt, getJwks } from '../../../utils/oidc.js'

const { mockLoggerInfo, mockLoggerWarn, mockLoggerError } = vi.hoisted(() => ({
  mockLoggerInfo: vi.fn(),
  mockLoggerWarn: vi.fn(),
  mockLoggerError: vi.fn()
}))

vi.mock('../../../../src/infra/logging/logger.js', () => ({
  createLogger: () => ({
    info: mockLoggerInfo,
    warn: mockLoggerWarn,
    error: mockLoggerError
  })
}))

const ENTRA_HOST = 'https://login.microsoftonline.com'
const TENANT_PATH = '/fake-tenant-id'

const USER_OID = '00000000-0000-0000-0000-000000000123'
const USER_TID = '00000000-0000-0000-0000-000000000456'
const HUB_USER_ID = '01a18d45-0000-7000-8000-000000000001'
const GUIDANCE_API = 'http://localhost:3001'

const PERF_TEST_SECRET = 'perf-test-secret-at-least-32-characters'
const PERF_TEST_HEADER = 'x-perf-test-sign-in-secret'

/**
 * Boots a Hapi server with the real auth plugin and login routes, plus a
 * protected route echoing the session credentials, so the Entra flow can be
 * driven end-to-end with `server.inject` and nock standing in for Entra.
 */
async function buildServer () {
  const { auth } = await import('../../../../src/server/plugins/auth/auth.js')
  const { routes } = await import('../../../../src/pages/login/routes.js')

  const server = Hapi.server()

  server.app.cache = server.cache({ segment: 'auth-session', expiresIn: 60_000 })

  await server.register(HapiCookie)
  await server.register(auth)

  server.route(routes)
  server.route({
    method: 'GET',
    path: '/protected',
    // Reads back any session, whatever its roles: the Viewer scope is
    // covered by the access-control tests.
    options: { auth: { access: { scope: false } } },
    handler: (request) => request.auth.credentials
  })

  await server.initialize()

  return server
}

function cookieHeader (response) {
  return (response.headers['set-cookie'] ?? [])
    .map((cookie) => cookie.split(';')[0])
    .join('; ')
}

/**
 * GET /login and return the OIDC parameters it sent to Entra, plus the
 * state cookie to replay on the callback.
 */
async function startLogin (server) {
  const response = await server.inject({ method: 'GET', url: '/login' })
  const location = new URL(response.headers.location)

  return {
    response,
    location,
    state: location.searchParams.get('state'),
    nonce: location.searchParams.get('nonce'),
    cookie: cookieHeader(response)
  }
}

function postCallback (server, { cookie, params }) {
  return server.inject({
    method: 'POST',
    url: '/login/callback',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      ...(cookie ? { cookie } : {})
    },
    payload: new URLSearchParams(params).toString()
  })
}

function mockTokenEndpoint (tokens, status = 200) {
  return nock(ENTRA_HOST)
    .post(`${TENANT_PATH}/oauth2/v2.0/token`)
    .reply(status, tokens)
}

/** The guidance API finding or making the user who signed in. */
function mockUsersEndpoint () {
  return nock(GUIDANCE_API)
    .post('/users', { tenantId: USER_TID, objectId: USER_OID, displayName: 'Test User' })
    .reply(201, { id: HUB_USER_ID })
}

function mockJwks () {
  return nock(ENTRA_HOST)
    .get(`${TENANT_PATH}/discovery/v2.0/keys`)
    .reply(200, getJwks())
}

function expectFailureLogged (type, level = 'error') {
  const [logged, other] = level === 'warn'
    ? [mockLoggerWarn, mockLoggerError]
    : [mockLoggerError, mockLoggerWarn]

  expect(other).not.toHaveBeenCalled()
  expect(logged).toHaveBeenCalledWith(
    expect.objectContaining({
      event: expect.objectContaining({ type, outcome: 'failure' })
    }),
    expect.stringContaining('Entra callback failed:')
  )
}

function expectStateMismatchReason (reason) {
  expect(mockLoggerWarn).toHaveBeenCalledWith(
    expect.objectContaining({
      error: expect.objectContaining({ message: reason })
    }),
    `Entra callback failed: ${reason}`
  )
}

describe('#loginController', () => {
  let server

  beforeEach(async () => {
    vi.stubEnv('AUTH_PROVIDER', 'entra')
    vi.resetModules()
    nock.disableNetConnect()

    server = await buildServer()
  })

  afterEach(async () => {
    await server.stop({ timeout: 0 })
    nock.cleanAll()
    nock.enableNetConnect()
    vi.unstubAllEnvs()
  })

  describe('#startEntraLogin', () => {
    test('redirects to the Entra authorize endpoint with PKCE, state, nonce and the form_post response mode', async () => {
      const { response, location } = await startLogin(server)

      expect(response.statusCode).toBe(302)
      expect(`${location.origin}${location.pathname}`).toBe(`${ENTRA_HOST}${TENANT_PATH}/oauth2/v2.0/authorize`)
      expect(Object.fromEntries(location.searchParams)).toEqual({
        client_id: 'fake-client-id',
        response_type: 'code',
        response_mode: 'form_post',
        redirect_uri: 'http://localhost:3000/login/callback',
        scope: 'User.Read openid profile email offline_access',
        state: expect.any(String),
        nonce: expect.any(String),
        code_challenge: expect.any(String),
        code_challenge_method: 'S256'
      })
    })

    test('sets an encrypted OIDC state cookie scoped to the callback', async () => {
      const { response, state } = await startLogin(server)
      const [stateCookie] = response.headers['set-cookie']

      expect(stateCookie).toMatch(/^entra-oidc=Fe26\.2\*\*/)
      expect(stateCookie).not.toContain(state)
      expect(stateCookie).toContain('Path=/login/callback')
      expect(stateCookie).toContain('HttpOnly')
    })

    test('lets the OIDC state cookie travel on Entra\'s cross-site form_post', async () => {
      const { response } = await startLogin(server)
      const [stateCookie] = response.headers['set-cookie']

      expect(stateCookie).toContain('SameSite=None')
      expect(stateCookie).toContain('Secure')
    })

    test('generates fresh values for every sign-in', async () => {
      const first = await startLogin(server)
      const second = await startLogin(server)

      expect(second.state).not.toBe(first.state)
      expect(second.nonce).not.toBe(first.nonce)
    })
  })

  describe('#handleEntraCallback', () => {
    test('exchanges the code, starts a session from the id_token claims and redirects to the hub', async () => {
      const { state, nonce, cookie } = await startLogin(server)
      const accessToken = generateEntraJwt()

      const tokenScope = nock(ENTRA_HOST)
        .post(`${TENANT_PATH}/oauth2/v2.0/token`, (body) => {
          const params = new URLSearchParams(body)

          return params.get('grant_type') === 'authorization_code' &&
              params.get('code') === 'auth-code' &&
              params.get('code_verifier')?.length > 0 &&
              params.get('redirect_uri') === 'http://localhost:3000/login/callback' &&
              params.get('client_secret') === 'fake-client-secret'
        })
        .reply(200, {
          access_token: accessToken,
          refresh_token: 'refresh-token',
          id_token: generateEntraJwt({ nonce, oid: USER_OID, tid: USER_TID })
        })
      mockJwks()
      const usersScope = mockUsersEndpoint()

      const callback = await postCallback(server, { cookie, params: { code: 'auth-code', state } })

      expect(tokenScope.isDone()).toBe(true)
      expect(usersScope.isDone()).toBe(true)
      expect(callback.statusCode).toBe(302)
      expect(callback.headers.location).toBe('/hub')

      const { result } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie: cookieHeader(callback) }
      })

      expect(result).toMatchObject({
        token: accessToken,
        refreshToken: 'refresh-token',
        userId: HUB_USER_ID,
        profile: {
          id: USER_OID,
          tenantId: USER_TID,
          displayName: 'Test User',
          email: 'testuser@example.com',
          roles: []
        }
      })
    })

    test('exchanges the code and populates roles from id_token into session profile', async () => {
      const { state, nonce, cookie } = await startLogin(server)
      const accessToken = generateEntraJwt()

      mockTokenEndpoint({
        access_token: accessToken,
        refresh_token: 'refresh-token',
        id_token: generateEntraJwt({ nonce, oid: USER_OID, roles: ['Hub.Editor', 'Hub.Viewer'] })
      })
      mockJwks()

      const callback = await postCallback(server, { cookie, params: { code: 'auth-code', state } })

      expect(callback.statusCode).toBe(302)

      const { result } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie: cookieHeader(callback) }
      })

      expect(result.roles).toEqual(['Hub.Viewer', 'Hub.Editor'])
      expect(result.scope).toEqual(['Hub.Viewer', 'Hub.Editor'])
      expect(result.profile.roles).toEqual(['Hub.Viewer', 'Hub.Editor'])
    })

    test('still starts the session when the hub cannot record the user, to find them later', async () => {
      const { state, nonce, cookie } = await startLogin(server)

      mockTokenEndpoint({
        access_token: generateEntraJwt(),
        id_token: generateEntraJwt({ nonce, oid: USER_OID, tid: USER_TID })
      })
      mockJwks()
      nock(GUIDANCE_API).post('/users').reply(503)

      const callback = await postCallback(server, { cookie, params: { code: 'auth-code', state } })
      const { result } = await server.inject({ method: 'GET', url: '/protected', headers: { cookie: cookieHeader(callback) } })

      expect(callback.headers.location).toBe('/hub')
      expect(result.userId).toBeUndefined()
      expect(mockLoggerWarn).toHaveBeenCalledWith(
        expect.objectContaining({ event: expect.objectContaining({ type: 'user_sign_in_failed' }) }),
        expect.any(String)
      )
    })

    test('clears the OIDC state cookie so it cannot be replayed', async () => {
      const { state, nonce, cookie } = await startLogin(server)

      mockTokenEndpoint({
        access_token: generateEntraJwt(),
        id_token: generateEntraJwt({ nonce, oid: USER_OID })
      })
      mockJwks()

      const callback = await postCallback(server, { cookie, params: { code: 'auth-code', state } })

      expect(callback.headers['set-cookie']).toEqual(
        expect.arrayContaining([expect.stringMatching(/^entra-oidc=; Max-Age=0/)])
      )
    })

    test('rejects a callback whose state does not match the cookie', async () => {
      const { cookie } = await startLogin(server)
      const tokenScope = mockTokenEndpoint({})

      const callback = await postCallback(server, { cookie, params: { code: 'auth-code', state: 'forged' } })

      expect(callback.statusCode).toBe(401)
      expect(tokenScope.isDone()).toBe(false)
      expectFailureLogged('entra_state_mismatch', 'warn')
      expectStateMismatchReason('State does not match the OIDC state cookie')
    })

    test('rejects a callback the browser sent without the OIDC state cookie', async () => {
      const { state } = await startLogin(server)

      const callback = await postCallback(server, { params: { code: 'auth-code', state } })

      expect(callback.statusCode).toBe(401)
      expectFailureLogged('entra_state_mismatch', 'warn')
      expectStateMismatchReason('OIDC state cookie not sent by the browser')
    })

    test('rejects a callback whose OIDC state cookie cannot be read', async () => {
      const { state } = await startLogin(server)

      const callback = await postCallback(server, { cookie: 'entra-oidc=not-sealed', params: { code: 'auth-code', state } })

      expect(callback.statusCode).toBe(401)
      expectFailureLogged('entra_state_mismatch', 'warn')
      expectStateMismatchReason('OIDC state cookie sent but could not be read')
    })

    test('rejects a callback without a code', async () => {
      const { state, cookie } = await startLogin(server)

      const callback = await postCallback(server, { cookie, params: { state } })

      expect(callback.statusCode).toBe(401)
      expectFailureLogged('entra_state_mismatch', 'warn')
      expectStateMismatchReason('Callback has no code')
    })

    test('rejects a callback without a state', async () => {
      const { cookie } = await startLogin(server)

      const callback = await postCallback(server, { cookie, params: { code: 'auth-code' } })

      expect(callback.statusCode).toBe(401)
      expectFailureLogged('entra_state_mismatch', 'warn')
      expectStateMismatchReason('Callback has no state')
    })

    test('never logs the code or state it was sent', async () => {
      const { state } = await startLogin(server)

      await postCallback(server, { params: { code: 'secret-auth-code', state } })

      const logged = JSON.stringify(mockLoggerWarn.mock.calls)

      expect(logged).not.toContain('secret-auth-code')
      expect(logged).not.toContain(state)
    })

    test('rejects and logs an error returned by Entra', async () => {
      const { state, cookie } = await startLogin(server)

      const callback = await postCallback(server, {
        cookie,
        params: { error: 'access_denied', error_description: 'User cancelled', state }
      })

      expect(callback.statusCode).toBe(401)
      expectFailureLogged('entra_callback_error', 'warn')
    })

    test('rejects when the code exchange fails', async () => {
      const { state, cookie } = await startLogin(server)

      mockTokenEndpoint({ error: 'invalid_grant', error_description: 'AADSTS70008' }, 400)

      const callback = await postCallback(server, { cookie, params: { code: 'auth-code', state } })

      expect(callback.statusCode).toBe(401)
      expect(callback.result.message).toBe('Authentication failed. Please try again.')
      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.objectContaining({
          event: expect.objectContaining({ type: 'entra_token_exchange_failed' }),
          error: expect.objectContaining({ message: expect.stringContaining('invalid_grant: AADSTS70008') })
        }),
        expect.stringContaining('invalid_grant: AADSTS70008')
      )
    })

    test('rejects an id_token issued for a different sign-in (nonce mismatch)', async () => {
      const { state, cookie } = await startLogin(server)

      mockTokenEndpoint({
        access_token: generateEntraJwt(),
        id_token: generateEntraJwt({ nonce: 'other-nonce', oid: USER_OID })
      })
      mockJwks()

      const callback = await postCallback(server, { cookie, params: { code: 'auth-code', state } })

      expect(callback.statusCode).toBe(401)
      expectFailureLogged('entra_token_verification_failed')
    })

    test('rejects an id_token without an oid claim', async () => {
      const { state, nonce, cookie } = await startLogin(server)

      mockTokenEndpoint({
        access_token: generateEntraJwt(),
        id_token: generateEntraJwt({ nonce })
      })
      mockJwks()

      const callback = await postCallback(server, { cookie, params: { code: 'auth-code', state } })

      expect(callback.statusCode).toBe(401)
      expectFailureLogged('entra_token_verification_failed')
    })

    test('rejects an id_token with a forged signature and starts no session', async () => {
      const { state, nonce, cookie } = await startLogin(server)

      mockTokenEndpoint({
        access_token: generateEntraJwt(),
        id_token: generateEntraJwt({ nonce, oid: USER_OID })
      })
      // Entra's published key is not the one that signed the token
      nock(ENTRA_HOST)
        .get(`${TENANT_PATH}/discovery/v2.0/keys`)
        .reply(200, { keys: [{ kty: 'RSA', kid: ENTRA_TEST_KID, use: 'sig', n: 'xGOr-H7A-PWLt', e: 'AQAB' }] })

      const response = await postCallback(server, { cookie, params: { code: 'auth-code', state } })

      expect(response.statusCode).toBe(401)
      expect(response.headers['set-cookie']).not.toEqual(
        expect.arrayContaining([expect.stringMatching(/^sid/)])
      )
      expectFailureLogged('entra_token_verification_failed')

      // Still unauthenticated: the cookie strategy redirects to the sign-in page
      const { statusCode } = await server.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie: cookieHeader(response) }
      })

      expect(statusCode).toBe(302)
    })
  })

  describe('#loginAsDevUser', () => {
    test('assigns roles from DEV_USER_ROLES configuration', async () => {
      vi.stubEnv('AUTH_PROVIDER', 'local')
      vi.stubEnv('DEV_USER_ROLES', 'Hub.Editor,Hub.Viewer')
      vi.resetModules()

      const localServer = await buildServer()

      const response = await localServer.inject({
        method: 'GET',
        url: '/login'
      })

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe('/hub')

      const { result } = await localServer.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie: cookieHeader(response) }
      })

      expect(result.roles).toEqual(['Hub.Viewer', 'Hub.Editor'])
      expect(result.profile.roles).toEqual(['Hub.Viewer', 'Hub.Editor'])

      await localServer.stop({ timeout: 0 })
    })

    test('handles empty or whitespace in DEV_USER_ROLES configuration', async () => {
      vi.stubEnv('AUTH_PROVIDER', 'local')
      vi.stubEnv('DEV_USER_ROLES', '  ')
      vi.resetModules()

      const localServer = await buildServer()

      const response = await localServer.inject({
        method: 'GET',
        url: '/login'
      })

      const { result } = await localServer.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie: cookieHeader(response) }
      })

      expect(result.roles).toEqual([])
      expect(result.profile.roles).toEqual([])

      await localServer.stop({ timeout: 0 })
    })
  })

  describe('#startLogin perf test sign-in', () => {
    let perfServer

    async function buildPerfServer (environment) {
      vi.stubEnv('CDP_ENVIRONMENT', environment)
      vi.stubEnv('PERF_TEST_SIGN_IN_SECRET', PERF_TEST_SECRET)
      vi.resetModules()

      perfServer = await buildServer()
    }

    function login (secret) {
      return perfServer.inject({
        method: 'GET',
        url: '/login',
        headers: secret ? { [PERF_TEST_HEADER]: secret } : {}
      })
    }

    function mockPerfUserEndpoint () {
      return nock(GUIDANCE_API)
        .post('/users', {
          tenantId: 'perf-test',
          objectId: 'perf-test-user',
          displayName: 'Perf Test User'
        })
        .reply(201, { id: HUB_USER_ID })
    }

    afterEach(async () => {
      await perfServer?.stop({ timeout: 0 })
    })

    test('signs in the perf user', async () => {
      await buildPerfServer('perf-test')
      const usersScope = mockPerfUserEndpoint()

      const response = await login(PERF_TEST_SECRET)

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe('/hub')
      expect(usersScope.isDone()).toBe(true)

      const { result } = await perfServer.inject({
        method: 'GET',
        url: '/protected',
        headers: { cookie: cookieHeader(response) }
      })

      expect(result.profile.id).toBe('perf-test-user')
      expect(result.roles).toEqual(['Hub.Viewer', 'Hub.Editor', 'Hub.Admin'])
      expect(result.userId).toBe(HUB_USER_ID)
    })

    test('wrong secret goes to Entra', async () => {
      await buildPerfServer('perf-test')

      const response = await login('a-wrong-secret')

      expect(new URL(response.headers.location).origin).toBe(ENTRA_HOST)
      expect(mockLoggerWarn).toHaveBeenCalledWith(
        { type: 'perf_test_sign_in_rejected' },
        expect.any(String)
      )
      expect(JSON.stringify(mockLoggerWarn.mock.calls))
        .not.toContain('a-wrong-secret')
    })

    test('no secret goes to Entra', async () => {
      await buildPerfServer('perf-test')

      const response = await login()

      expect(new URL(response.headers.location).origin).toBe(ENTRA_HOST)
      expect(mockLoggerWarn).not.toHaveBeenCalled()
    })

    test('ignored outside perf-test', async () => {
      await buildPerfServer('prod')

      const response = await login(PERF_TEST_SECRET)

      expect(new URL(response.headers.location).origin).toBe(ENTRA_HOST)
    })
  })
})
