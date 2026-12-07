import { CSRF_NAME } from '../../../src/constants/csrf.js'
import { mergeCookies } from './cookies.js'

const FORM = 'application/x-www-form-urlencoded'

/**
 * Visits a page, as a browser does before it posts a form, to be given the
 * CSRF cookie.
 *
 * @param {import('@hapi/hapi').Server} server
 * @param {string} [url] - A page that is open to everyone
 * @returns {Promise<string>} A `Cookie` header value carrying the crumb cookie
 */
async function crumbCookieOf (server, url = '/cookies') {
  const response = await server.inject({ method: 'GET', url })

  return mergeCookies('', response.headers['set-cookie'])
    .split('; ')
    .filter((cookie) => cookie.startsWith(`${CSRF_NAME}=`))
    .join('; ')
}

/**
 * @param {string} cookie - A `Cookie` header value
 * @returns {string | undefined} The crumb cookie's token
 */
function crumbOf (cookie) {
  const pair = cookie.split('; ').find((each) => each.startsWith(`${CSRF_NAME}=`))

  return pair?.slice(CSRF_NAME.length + 1)
}

/**
 * The tokens a page's forms post, so a test can check each sends the cookie's.
 *
 * @param {Document} document
 * @returns {Set<string | undefined>} Each post form's token, or `undefined`
 *   for a form without one
 */
function crumbsOf (document) {
  const forms = [...document.querySelectorAll('form[method="post" i]')]

  return new Set(forms.map((form) => form.elements.namedItem(CSRF_NAME)?.value))
}

/**
 * @param {string | object | undefined} payload - What a test posts
 * @param {string} token
 * @returns {string | object} The payload, with the token if it had none
 */
function withCrumb (payload, token) {
  if (typeof payload === 'string') {
    if (new URLSearchParams(payload).has(CSRF_NAME)) {
      return payload
    }

    return `${payload}${payload ? '&' : ''}${CSRF_NAME}=${encodeURIComponent(token)}`
  }

  if (payload && CSRF_NAME in payload) {
    return payload
  }

  return { ...payload, [CSRF_NAME]: token }
}

/**
 * Posts as a browser's form does: with the token from the crumb cookie in the
 * body. A payload that carries a token of its own keeps it, and a request with
 * no crumb cookie is sent as it is.
 *
 * @param {import('@hapi/hapi').Server} server
 * @param {import('@hapi/shot').RequestOptions} options - As for `server.inject`
 * @returns {Promise<import('@hapi/shot').ResponseObject>}
 */
function postWithCrumb (server, options) {
  const headers = options.headers ?? {}
  const token = crumbOf(headers.cookie ?? '')

  if (!token) {
    return server.inject({ ...options, method: 'POST' })
  }

  const payload = withCrumb(options.payload ?? '', token)
  const contentType = typeof payload === 'string' ? { 'content-type': headers['content-type'] ?? FORM } : {}

  return server.inject({
    ...options,
    method: 'POST',
    headers: { ...headers, ...contentType },
    payload
  })
}

export { crumbCookieOf, crumbOf, crumbsOf, postWithCrumb }
