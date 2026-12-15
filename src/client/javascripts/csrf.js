/**
 * @module The CSRF token the page was rendered with, for the scripts that
 * post without a form of their own to carry it.
 */

/**
 * @returns {{ name: string, value: string } | null} The field the token is
 *   sent in, or null when the page has none
 */
function csrfField () {
  const meta = document.querySelector('meta[name="csrf-token"]')

  if (!meta?.content) {
    return null
  }

  return { name: meta.dataset.field, value: meta.content }
}

/**
 * @param {URLSearchParams} body
 * @returns {URLSearchParams} `body`, with the token added when the page has one
 */
function withCsrf (body) {
  const field = csrfField()

  if (field) {
    body.set(field.name, field.value)
  }

  return body
}

export {
  csrfField,
  withCsrf
}
