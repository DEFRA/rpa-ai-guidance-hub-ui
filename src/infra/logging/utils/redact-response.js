import { SAME_ORIGIN_BASE } from '../../../pages/common/relative-href.js'

/**
 * The only response headers that are logged. A list of what is allowed rather
 * than what is not, so a header added later is kept out until chosen.
 */
const LOGGED_HEADERS = ['content-length', 'content-type']

/**
 * @private
 * @param {string} location
 * @returns {string|null} Where the redirect goes, without its query or
 *   fragment: an absolute location keeps its origin, a relative one is just
 *   its path. Null when it is not a URL.
 */
function _pathOf (location) {
  if (URL.canParse(location)) {
    const url = new URL(location)

    return `${url.origin}${url.pathname}`
  }

  if (!location.startsWith('/')) {
    return null
  }

  return new URL(location, SAME_ORIGIN_BASE).pathname
}

/**
 * @private
 * @param {Object<string, unknown>} headers
 * @returns {Object<string, unknown>} The logged headers, and the location
 *   without its query
 */
function _loggedHeaders (headers) {
  const logged = {}

  LOGGED_HEADERS
    .filter((name) => headers[name] !== undefined)
    .forEach((name) => { logged[name] = headers[name] })

  const location = typeof headers.location === 'string' ? _pathOf(headers.location) : null

  if (location) {
    logged.location = location
  }

  return logged
}

/**
 * A `res` log serializer that keeps what people type out of the logs. A
 * redirect back to a search carries the words in its location, so only the
 * location's path is kept.
 *
 * @param {Object} res - As serialized by pino's standard response serializer
 * @returns {Object}
 */
function redactResponse (res) {
  const redacted = { ...res }

  if (res.headers) {
    redacted.headers = _loggedHeaders(res.headers)
  }

  return redacted
}

export { redactResponse }
