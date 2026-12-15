import { randomUUID as uuidv4 } from 'node:crypto'

import Boom from '@hapi/boom'
import Jwt from '@hapi/jwt'

import * as oidc from '../../server/plugins/auth/oidc.js'
import { config } from '../../config/config.js'
import { createLogger } from '../../infra/logging/logger.js'
import { buildErrorLog } from '../../infra/logging/utils/build-error-log.js'
import { OIDC_STATE_COOKIE } from '../../server/plugins/auth/auth.js'
import {
  hasPerfTestSecret,
  sentPerfTestSecret
} from '../../server/plugins/auth/perf-test-sign-in.js'
import * as usersService from '../../services/users.js'
import { mockUser } from './mock-user.js'
import { perfTestUser } from './perf-test-user.js'

const logger = createLogger()

const AUTH_FAIL_MESSAGE = 'Authentication failed. Please try again.'

/**
 * GET /login — 'entra' provider. Signs in the perf test user when the
 * request carries the perf test secret (CDP dev, test and perf-test only), and otherwise
 * starts the Entra sign-in. A wrong or unusable secret is logged and falls
 * through to Entra, so k6 sees a redirect away from /hub.
 *
 * @param {Hapi.Request} request
 * @param {Hapi.ResponseToolkit} h
 * @returns {Promise<any>}
 */
async function startLogin (request, h) {
  if (hasPerfTestSecret(request)) {
    return loginAsPerfTestUser(request, h)
  }

  if (sentPerfTestSecret(request)) {
    logger.warn(
      { type: 'perf_test_sign_in_rejected' },
      'Perf test sign-in rejected: wrong secret, or not enabled here'
    )
  }

  return startEntraLogin(request, h)
}

/**
 * Starts the Entra OIDC authorization code flow (from `startLogin`): holds
 * the state, nonce and PKCE verifier in the (encrypted) OIDC state cookie
 * and redirects to Entra's authorize endpoint.
 *
 * @param {Hapi.Request} _request
 * @param {Hapi.ResponseToolkit} h
 * @returns {Hapi.ResponseObject}
 */
function startEntraLogin (_request, h) {
  const { url, state, nonce, codeVerifier } = oidc.buildAuthorizationRequest()

  return h
    .redirect(url)
    .state(OIDC_STATE_COOKIE, { state, nonce, codeVerifier })
}

/**
 * POST /login/callback (Redirect URI) — 'entra' provider. Entra posts the
 * authorization response here (`response_mode=form_post`). Checks it against
 * the OIDC state cookie, exchanges the code for tokens, verifies the
 * id_token and starts a session.
 *
 * @param {Hapi.Request} request
 * @param {Hapi.ResponseToolkit} h
 * @returns {Promise<any>}
 */
async function handleEntraCallback (request, h) {
  const payload = request.payload
  const oidcState = request.state[OIDC_STATE_COOKIE]

  h.unstate(OIDC_STATE_COOKIE)

  if (payload.error) {
    _failLogin(new Error(`${payload.error}: ${payload.errorDescription}`), 'entra_callback_error', 'warn')
  }

  if (!_isValidCallback(payload, oidcState)) {
    _failLogin(
      new Error(_invalidCallbackReason(request, payload, oidcState)),
      'entra_state_mismatch',
      'warn'
    )
  }

  let tokens

  try {
    tokens = await oidc.exchangeCode({ code: payload.code, codeVerifier: oidcState.codeVerifier })
  } catch (err) {
    _failLogin(err, 'entra_token_exchange_failed', 'error')
  }

  let profile

  try {
    const claims = await oidc.verifyIdToken(tokens.id_token, { nonce: oidcState.nonce })

    profile = oidc.profileFromClaims(claims)
  } catch (err) {
    _failLogin(err, 'entra_token_verification_failed', 'error')
  }

  return _startSession(request, h, {
    profile,
    token: tokens.access_token,
    refreshToken: tokens.refresh_token
  })
}

/**
 * The `failAction` for `/login/callback`: a body that is not what Entra
 * posts (none at all, or a field that is not a string) is rejected like
 * any other bad callback - a logged, generic 401 - and the OIDC state
 * cookie is cleared.
 *
 * @param {Hapi.Request} _request
 * @param {Hapi.ResponseToolkit} h
 * @param {Error} error - Joi's validation error
 * @throws {Boom.Boom} always
 */
function rejectInvalidCallback (_request, h, error) {
  h.unstate(OIDC_STATE_COOKIE)

  _failLogin(error, 'entra_callback_invalid', 'warn')
}

/**
 * GET /login — 'local' provider. Signs in as a fixed mock user for local
 * development, standing in for a completed Entra ID sign-in without
 * performing any OAuth round-trip.
 *
 * @param {Hapi.Request} request
 * @param {Hapi.ResponseToolkit} h
 * @returns {Promise<any>}
 */
async function loginAsDevUser (request, h) {
  const token = _mockSessionToken(mockUser.id)

  const profile = {
    ...mockUser,
    roles: _getMockUserRoles()
  }

  return _startSession(request, h, { profile, token })
}

/**
 * Signs in the perf test user, after `startLogin` has
 * checked the secret. Like the local mock, there is no OAuth round-trip.
 *
 * @param {Hapi.Request} request
 * @param {Hapi.ResponseToolkit} h
 * @returns {Promise<any>}
 */
async function loginAsPerfTestUser (request, h) {
  logger.info({ type: 'perf_test_sign_in' }, 'Perf test user signed in')

  const token = _mockSessionToken(perfTestUser.id)

  return _startSession(request, h, { profile: perfTestUser, token })
}

/**
 * GET /logout — clears the local session and the sign-in cookie, then ends
 * the Entra single sign-on session so the next sign-in asks for an account.
 * The sign-in cookie is cleared even when the session has expired.
 * @param {Hapi.Request} request
 * @param {Hapi.ResponseToolkit} h
 * @returns {Promise<any>}
 */
async function logout (request, h) {
  if (request.auth.isAuthenticated) {
    const { sessionId } = request.auth.credentials

    await request.server.app.cache.drop(`auth-session:${sessionId}`)
  }

  await request.yar.reset()
  request.cookieAuth.clear()

  if (config.get('auth.provider') !== 'entra') {
    return h.redirect('/')
  }

  return h.redirect(oidc.buildLogoutUrl())
}

/**
 * @private
 * A well-formed JWT with a future `exp` for the mock sign-ins.
 * `_validateSessionToken` in `auth.js` decodes and time-checks the
 * session's token on every request, whatever the provider, but does not
 * verify its signature for the mock users.
 *
 * @param {string} sub - The user's id
 * @returns {string}
 */
function _mockSessionToken (sub) {
  return Jwt.token.generate(
    { sub },
    { key: 'dev-auth-mock-key', algorithm: 'HS256' },
    { ttlSec: config.get('session.auth.cookieTtl') / 1000 }
  )
}

/**
 * @private
 * Parses the comma-separated roles from the `DEV_USER_ROLES` environment
 * variable for the local development mock user.
 *
 * @returns {string[]} Array of role names
 */
function _getMockUserRoles () {
  const rolesConfig = process.env.DEV_USER_ROLES

  if (!rolesConfig) {
    return []
  }

  return rolesConfig
    .split(',')
    .map((role) => role.trim())
    .filter(Boolean)
}

/**
 * @private
 * Finds or makes the user in the hub, stores the session server-side with
 * the hub's id for them, sets the session cookie and redirects to the hub.
 *
 * @param {Hapi.Request} request
 * @param {Hapi.ResponseToolkit} h
 * @param {{ profile: object, token: string, refreshToken?: string }} session
 * @returns {Promise<any>}
 */
async function _startSession (request, h, { profile, token, refreshToken }) {
  const sessionId = uuidv4()
  const userId = await _userIdFor(profile)

  await request.server.app.cache.set(`auth-session:${sessionId}`, { profile, token, refreshToken, userId })

  request.cookieAuth.set({ sessionId })

  return h.redirect('/hub')
}

/**
 * @private
 * The hub's id for the user signing in. A failure does not stop them signing
 * in: the session goes without the id, which is found the first time it is
 * needed (`usersService.userIdOf`).
 *
 * @param {object} profile
 * @returns {Promise<string|undefined>}
 */
async function _userIdFor (profile) {
  try {
    return await usersService.signIn(profile)
  } catch (err) {
    logger.warn(buildErrorLog(err, { type: 'user_sign_in_failed' }), `Could not find or make the user at sign-in: ${err.message}`)

    return undefined
  }
}

/**
 * @private
 * @param {Error} error
 * @param {string} type
 * @param {'warn' | 'error'} level - `warn` for failures a user can cause,
 *   `error` for ones that indicate a fault on our side
 * @throws {Boom.Boom} always - a generic 401 that hides the cause
 */
function _failLogin (error, type, level) {
  logger[level](buildErrorLog(error, { type }), `Entra callback failed: ${error.message}`)

  throw Boom.unauthorized(AUTH_FAIL_MESSAGE)
}

/**
 * @private
 * Whether the callback carries a code and a `state` matching the one held in
 * the OIDC state cookie.
 *
 * @param {{ code?: string, state?: string }} params
 * @param {{ state?: string, nonce?: string } | undefined} oidcState
 * @returns {boolean}
 */
function _isValidCallback (params, oidcState) {
  if (!params.code || !oidcState?.nonce) {
    return false
  }

  if (!params.state) {
    return false
  }

  return params.state === oidcState.state
}

/**
 * @private
 * Why `_isValidCallback` rejected a callback, for the log. Tells a state
 * cookie the browser never sent (a SameSite problem) from one it sent that
 * could not be read (e.g. the cookie password changed). Names what is wrong,
 * never the values.
 *
 * @param {Hapi.Request} request
 * @param {{ code?: string, state?: string }} params
 * @param {{ state?: string, nonce?: string } | undefined} oidcState
 * @returns {string}
 */
function _invalidCallbackReason (request, params, oidcState) {
  if (!oidcState?.nonce) {
    const cookieSent = (request.headers.cookie ?? '').includes(`${OIDC_STATE_COOKIE}=`)

    return cookieSent
      ? 'OIDC state cookie sent but could not be read'
      : 'OIDC state cookie not sent by the browser'
  }

  if (!params.code) {
    return 'Callback has no code'
  }

  if (!params.state) {
    return 'Callback has no state'
  }

  return 'State does not match the OIDC state cookie'
}

export {
  handleEntraCallback,
  loginAsDevUser,
  loginAsPerfTestUser,
  logout,
  rejectInvalidCallback,
  startEntraLogin,
  startLogin
}
