import Hapi from '@hapi/hapi'

import { CSRF_NAME } from '../../../src/constants/csrf.js'

const SHIM = Symbol.for('rpa.sendCrumbWithPosts')
const NO_CRUMB = 'x-test-no-crumb'
const FORM = 'application/x-www-form-urlencoded'

/**
 * @param {string} cookie - A `Cookie` header value
 * @param {string} name
 * @returns {string | undefined} The cookie's value
 */
function cookieValue (cookie, name) {
  const pair = cookie.split('; ').find((each) => each.startsWith(`${name}=`))

  return pair?.slice(name.length + 1)
}

/**
 * @param {unknown} payload - What a test posts
 * @param {string} name - The field to add
 * @param {string} value
 * @returns {unknown} The payload with the token in it
 */
function withToken (payload, name, value) {
  if (typeof payload === 'string') {
    return `${payload}${payload ? '&' : ''}${name}=${encodeURIComponent(value)}`
  }

  return { ...payload, [CSRF_NAME]: value }
}

/**
 * Makes every POST a test injects with a crumb cookie carry the matching
 * token, as the browser's form would, so a test about a page's own behaviour
 * need not repeat the token. A request with no crumb cookie (one not signed in)
 * is left alone, as is one that sends the `x-test-no-crumb` header: the
 * tests of the token itself use that to post what they choose.
 *
 * Wraps every server `Hapi.server` makes after this runs.
 */
function sendCrumbWithPosts () {
  if (Hapi[SHIM]) {
    return
  }

  const create = Hapi.server

  Hapi.server = function (...args) {
    const server = create.apply(this, args)
    const inject = server.inject.bind(server)

    server.inject = (options) => {
      const request = typeof options === 'string' ? { url: options } : options
      const headers = request.headers ?? {}
      const token = cookieValue(headers.cookie ?? '', CSRF_NAME)

      if (request.method?.toUpperCase() !== 'POST' || !token || headers[NO_CRUMB]) {
        return inject(options)
      }

      const posted = request.payload !== undefined && typeof request.payload !== 'string'
        ? request.payload
        : request.payload ?? ''

      return inject({
        ...request,
        headers: { ...headers, ...(typeof posted === 'string' ? { 'content-type': headers['content-type'] ?? FORM } : {}) },
        payload: withToken(posted, CSRF_NAME, token)
      })
    }

    return server
  }

  Hapi[SHIM] = true
}

export { NO_CRUMB, sendCrumbWithPosts }
