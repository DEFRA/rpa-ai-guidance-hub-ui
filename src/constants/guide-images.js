/**
 * @module Which of a guide's pictures the UI serves, and the placeholder shown
 * for one that cannot be shown. Shared by the server-drawn guide, the viewer
 * and the asset route, so a picture fails the same way whichever drew it.
 */

import { MIME_TYPES } from './mime-types.js'

/** The content type the asset route serves for each picture extension. */
const SERVED_IMAGE_TYPES = Object.freeze(new Map([
  ['png', MIME_TYPES.PNG],
  ['jpg', MIME_TYPES.JPEG],
  ['jpeg', MIME_TYPES.JPEG],
  ['jpe', MIME_TYPES.JPEG],
  ['webp', MIME_TYPES.WEBP]
]))

const GUIDE_ASSET = /^\/guides\/[^/]+\/assets\/[^/]*?(?:\.([^./]*))?$/

// Any base will do: only a root-relative address can be a guide asset.
const ANY_ORIGIN = 'http://localhost'

const PLACEHOLDER_CLASS = 'app-guide-image-error'

const PLACEHOLDER_TITLE = 'This picture cannot be shown.'

const PLACEHOLDER_HELP = 'Refresh the page to try again. If it still does not show, contact the AI Capability and Enablement team.'

// The most of a picture's alt text the placeholder quotes; some are long.
const ALT_MAX_LENGTH = 100

const ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}

/**
 * @param {string} href - A picture's address, as the page has it
 * @returns {boolean} Whether the address is a guide asset of a type the
 *   asset route never serves, so it can never be shown
 */
function isUnservedImage (href) {
  const match = GUIDE_ASSET.exec(_pathOf(href))

  if (!match) {
    return false
  }

  return !SERVED_IMAGE_TYPES.has(match[1]?.toLowerCase())
}

/**
 * @private
 * @param {string} href
 * @returns {string} `href`'s path, without its query or fragment; empty for
 *   another origin's or one that cannot be parsed
 */
function _pathOf (href) {
  if (!href.startsWith('/') || href.startsWith('//')) {
    return ''
  }

  try {
    return new URL(href, ANY_ORIGIN).pathname
  } catch {
    // e.g. `/\[` - read as `//[`, a host that cannot be parsed
    return ''
  }
}

/**
 * @param {string} alt - The picture's alt text
 * @returns {string[]} The placeholder's lines, in order
 */
function placeholderLines (alt) {
  const description = alt?.trim()

  if (!description) {
    return [PLACEHOLDER_TITLE, PLACEHOLDER_HELP]
  }

  return [`The picture of ‘${_shortened(description)}’ cannot be shown.`, PLACEHOLDER_HELP]
}

/**
 * @private
 * @param {string} text
 * @returns {string} `text`, cut to `ALT_MAX_LENGTH` with an ellipsis when
 *   longer
 */
function _shortened (text) {
  if (text.length <= ALT_MAX_LENGTH) {
    return text
  }

  return `${text.slice(0, ALT_MAX_LENGTH - 1).trimEnd()}…`
}

/**
 * @param {string} alt - The picture's alt text
 * @returns {string} The placeholder, as HTML that is safe to output unescaped
 *   where the picture would be
 */
function imagePlaceholderHtml (alt) {
  const lines = placeholderLines(alt).map(line =>
    `<span class="${PLACEHOLDER_CLASS}__line">${_escape(line)}</span>`
  )

  return `<span class="${PLACEHOLDER_CLASS}">${lines.join(' ')}</span>`
}

/**
 * @private
 * @param {string} text
 * @returns {string}
 */
function _escape (text) {
  return String(text).replaceAll(/[&<>"']/g, character => ESCAPES[character])
}

export {
  PLACEHOLDER_CLASS,
  SERVED_IMAGE_TYPES,
  imagePlaceholderHtml,
  isUnservedImage,
  placeholderLines
}
