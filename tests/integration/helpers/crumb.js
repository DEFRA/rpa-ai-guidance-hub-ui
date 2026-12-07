import { CSRF_NAME } from '../../../src/constants/csrf.js'
import { mergeCookies } from './cookies.js'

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

export { crumbCookieOf }
