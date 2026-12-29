/**
 * @module Where a guide's address takes the reader: its fragment, or, for one
 * that names only a section - `?section=…`, as the stepper's address follows
 * the reader (guide-contents.js) - that heading. The server picks the page,
 * and says which heading on it `section` names; it is the browser that goes to
 * a heading, and only for a fragment.
 */

const ADDRESSED = '[data-guide-addressed]'
const STEPPER = '[data-guide-format="stepper"]'

/**
 * @param {string} hash - The address's
 * @returns {string} The id it names; empty for none, or a malformed one
 */
function fragmentId (hash) {
  try {
    return decodeURIComponent(hash.slice(1))
  } catch {
    return ''
  }
}

/**
 * @param {Document} doc
 * @returns {boolean} Whether the address's `section` names a heading of the
 *   guide
 */
function namesHeading (doc) {
  return doc.querySelector(ADDRESSED) !== null
}

/**
 * @private
 * @param {Document} doc
 * @returns {HTMLElement|null} The heading the address names by `section`. Null
 *   when it names none, or, in the stepper, a section's own, which is the start
 *   of its page, where the reader already is
 */
function _sectionTarget (doc) {
  if (!namesHeading(doc)) {
    return null
  }

  const id = doc.querySelector(ADDRESSED).dataset.guideAddressed
  const heading = doc.getElementById(id)
  const page = heading?.closest('[data-guide-page]')

  if (doc.querySelector(STEPPER) && page?.dataset.guidePageSection === id) {
    return null
  }

  return heading
}

/**
 * @param {{hash: string}} location - The page's
 * @param {Document} doc
 * @returns {HTMLElement|null} What the address goes to: its fragment's
 *   element, or, when the page has none, its `section`'s heading
 */
function addressedElement (location, doc) {
  return doc.getElementById(fragmentId(location.hash)) ?? _sectionTarget(doc)
}

export { addressedElement, fragmentId, namesHeading }
