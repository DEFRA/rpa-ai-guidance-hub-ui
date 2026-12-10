const REDACTED = '[REDACTED]'

/**
 * The only request headers that are logged. A list of what is allowed rather
 * than what is not, so a header added later is kept out until chosen.
 */
const LOGGED_HEADERS = ['host', 'user-agent', 'x-cdp-request-id', 'x-forwarded-for']

/**
 * @private
 * @param {string} referer
 * @returns {string|null} The page the referer names, built from only its
 *   origin and path, so no query, fragment or credentials. Null when it is not
 *   a web URL, rather than logged as it came.
 */
function _pageOf (referer) {
  if (!URL.canParse(referer)) {
    return null
  }

  const url = new URL(referer)

  if (url.origin === 'null') {
    return null
  }

  return `${url.origin}${url.pathname}`
}

/**
 * @private
 * @param {Object<string, unknown>} query
 * @returns {Object<string, string>} Each parameter's name, with its value hidden
 */
function _redactedQuery (query) {
  return Object.fromEntries(Object.keys(query).map((name) => [name, REDACTED]))
}

/**
 * @private
 * @param {Object<string, string>} headers
 * @returns {Object<string, string>} The logged headers, and the referer without its query
 */
function _loggedHeaders (headers) {
  const logged = {}

  LOGGED_HEADERS
    .filter((name) => headers[name] !== undefined)
    .forEach((name) => { logged[name] = headers[name] })

  const referer = typeof headers.referer === 'string' ? _pageOf(headers.referer) : null

  if (referer) {
    logged.referer = referer
  }

  return logged
}

/**
 * A `req` log serializer that keeps what people type, in query parameters and
 * in the referer, out of the logs. Every query value is hidden, whatever its
 * name, as pages are GETs and search words travel in the URL.
 *
 * @param {Object} req - As serialized by pino's standard request serializer
 * @returns {Object}
 */
function redactRequest (req) {
  const redacted = { ...req }

  if (req.query) {
    redacted.query = _redactedQuery(req.query)
  }

  if (req.headers) {
    redacted.headers = _loggedHeaders(req.headers)
  }

  return redacted
}

export { redactRequest }
