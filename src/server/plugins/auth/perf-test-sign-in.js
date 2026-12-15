import { createHash, timingSafeEqual } from 'node:crypto'

import { config } from '../../../config/config.js'
import { createLogger } from '../../../infra/logging/logger.js'

const logger = createLogger()

const PERF_TEST_SIGN_IN_HEADER = 'x-perf-test-sign-in-secret'

/**
 * Whether the perf test suite may sign in with the shared secret: once it is
 * switched on and the secret is set, which config only allows in dev, test
 * and perf-test.
 *
 * @returns {boolean}
 */
function perfTestSignInEnabled () {
  if (!config.get('auth.perfTest.enabled')) {
    return false
  }

  return Boolean(config.get('auth.perfTest.secret'))
}

/**
 * Whether the request carries the right perf test secret, while perf test
 * sign-in is enabled. Compares digests in constant time, so neither the
 * secret nor its length leaks through timing. Logs a wrong secret.
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {boolean}
 */
function hasPerfTestSecret (request) {
  if (!perfTestSignInEnabled()) {
    return false
  }

  const sent = request.headers[PERF_TEST_SIGN_IN_HEADER]

  if (!sent) {
    return false
  }

  const expected = config.get('auth.perfTest.secret')

  if (!timingSafeEqual(_digest(sent), _digest(expected))) {
    logger.warn(
      { type: 'perf_test_sign_in_rejected' },
      'Perf test sign-in rejected: wrong secret'
    )

    return false
  }

  return true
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
  PERF_TEST_SIGN_IN_HEADER,
  perfTestSignInEnabled
}
