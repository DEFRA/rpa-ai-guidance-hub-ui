import { createHash, timingSafeEqual } from 'node:crypto'

import { config } from '../../../config/config.js'

const PERF_TEST_SIGN_IN_HEADER = 'x-perf-test-sign-in-secret'

const PERF_TEST_ENVIRONMENT = 'perf-test'

/**
 * Whether the perf test suite may sign in with the shared secret: only on
 * CDP perf-test, and only once the secret is set.
 *
 * @returns {boolean}
 */
function perfTestSignInEnabled () {
  if (config.get('cdpEnvironment') !== PERF_TEST_ENVIRONMENT) {
    return false
  }

  return Boolean(config.get('auth.perfTest.secret'))
}

/**
 * Whether the request carries the perf test sign-in header at all, right or
 * wrong.
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {boolean}
 */
function sentPerfTestSecret (request) {
  return Boolean(request.headers[PERF_TEST_SIGN_IN_HEADER])
}

/**
 * Whether the request carries the right perf test secret, while perf test
 * sign-in is enabled. Compares digests in constant time, so neither the
 * secret nor its length leaks through timing.
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {boolean}
 */
function hasPerfTestSecret (request) {
  if (!perfTestSignInEnabled()) {
    return false
  }

  if (!sentPerfTestSecret(request)) {
    return false
  }

  const sent = _digest(request.headers[PERF_TEST_SIGN_IN_HEADER])
  const expected = _digest(config.get('auth.perfTest.secret'))

  return timingSafeEqual(sent, expected)
}

/**
 * @private
 * @param {string} value
 * @returns {Buffer}
 */
function _digest (value) {
  return createHash('sha256').update(value).digest()
}

export {
  hasPerfTestSecret,
  PERF_TEST_ENVIRONMENT,
  PERF_TEST_SIGN_IN_HEADER,
  perfTestSignInEnabled,
  sentPerfTestSecret
}
