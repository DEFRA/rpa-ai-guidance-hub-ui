/**
 * @module Where a guide's address takes the reader: its fragment, or, for one
 * that names only a section - `?section=…`, as the stepper's address follows
 * the reader (guide-contents.js) - that heading. The server picks the page; it
 * is the browser that goes to a heading, and only for a fragment.
 */

// The contents' entries for headings an address can name. In the stepper a
// section's own heading is the start of its page, where the reader already is.
const SUBHEADING_ENTRIES = '.app-guide-contents__link'
const ALL_ENTRIES = '[data-guide-contents-section]'
const TRADITIONAL = '[data-guide-format="traditional"]'

/**
 * @private
 * @param {string} hash
 * @returns {string} The id it names; empty for none, or a malformed one
 */
function _fragmentId (hash) {
  try {
    return decodeURIComponent(hash.slice(1))
  } catch {
    return ''
  }
}

/**
 * @param {{search: string}} location - The page's
 * @param {Document} doc
 * @returns {HTMLElement|null} The heading the address names by `section`,
 *   found by way of the contents' entry, which has both the anchor the stepper
 *   names it by and the heading's anchor on the page, as the two can differ.
 *   Null when the address names no heading, or, in the stepper, a section's
 *   own.
 */
function sectionTarget (location, doc) {
  const section = new URLSearchParams(location.search).get('section')

  if (!section) {
    return null
  }

  const selector = doc.querySelector(TRADITIONAL) ? ALL_ENTRIES : SUBHEADING_ENTRIES
  const entries = Array.from(doc.querySelectorAll(selector))
  const entry = entries.find(link => link.dataset.guideContentsSection === section)

  return entry ? doc.getElementById(entry.dataset.guideContentsTarget) : null
}

/**
 * @param {{search: string, hash: string}} location - The page's
 * @param {Document} doc
 * @returns {HTMLElement|null} What the address goes to: its fragment's
 *   element, or, when the page has none, its `section`'s heading
 */
function addressedElement (location, doc) {
  return doc.getElementById(_fragmentId(location.hash)) ?? sectionTarget(location, doc)
}

export { addressedElement, sectionTarget }
