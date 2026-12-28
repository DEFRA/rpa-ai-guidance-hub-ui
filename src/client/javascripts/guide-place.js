/**
 * @module Where the reader is in a guide, so that changing its format brings
 * them back to the same place rather than to the page the server showed.
 */

/**
 * @typedef {Object} PlaceMark
 * @property {number} top - How far below the top of the window it is
 * @property {string} href - The address of the page of the guide it is on
 * @property {string} id - A heading's id, or '' for the start of a page
 */

// How far down the window a heading must have scrolled to count as the one
// being read: 120 pixels, or a fifth of a short window (the prototype's
// guide-position.js).
const READING_LINE = 120
const READING_LINE_SHARE = 0.2

// How far below the bar's space the line is at least, so that a heading a link
// goes to, which stops 20 pixels below it (_app-guide-bar.scss), has reached it.
const BELOW_BAR = 24

/**
 * Where the reader is: the last of the marks that has scrolled up to the
 * reading line, or the first of them if none has. The guide's contents follow
 * the same rule (guide-contents.js).
 *
 * @template {{top: number}} Mark
 * @param {Mark[]} marks - In the order they are on the page
 * @param {number} line - The reading line, from the top of the window
 * @returns {Mark|null} Null when there are none
 */
function readerPlace (marks, line) {
  return marks.findLast(mark => mark.top <= line) ?? marks[0] ?? null
}

/**
 * The address of a place in the guide. It names the page, which the stepper
 * shows, and the heading, which the browser goes to in either format.
 *
 * @param {{href: string, id: string}} place
 * @returns {string}
 */
function placeHref ({ href, id }) {
  return id ? `${href}#${encodeURIComponent(id)}` : href
}

/**
 * @private
 * @returns {PlaceMark[]} Each shown page's start and the headings with an id
 *   on it, in page order
 */
function _placeMarks () {
  const pages = document.querySelectorAll('[data-guide-page]:not([hidden])')

  return Array.from(pages).flatMap((page) => {
    const href = page.dataset.guidePageHref
    const headings = page.querySelectorAll('h2[id], h3[id], h4[id], h5[id], h6[id]')

    return [page, ...headings].map(element => ({
      top: element.getBoundingClientRect().top,
      href,
      id: element === page ? '' : element.id
    }))
  })
}

/**
 * @returns {number} How much of the top of the window the bar that repeats the
 *   guide's title covers when it shows (guide-bar.js); 0 where there is no bar,
 *   as in a narrow window
 */
function barSpace () {
  return document.querySelector('[data-guide-bar-panel]')?.offsetHeight ?? 0
}

/**
 * @private
 * @returns {number} The highest the reading line can be
 */
function _highestLine () {
  const space = barSpace()

  return space > 0 ? space + BELOW_BAR : 0
}

/**
 * @returns {number} The reading line; at the very end of the guide the last
 *   headings can never scroll that high, so there it is the window's foot
 */
function readingLine () {
  const scroller = document.scrollingElement ?? document.documentElement
  const atEnd = window.innerHeight + window.scrollY >= scroller.scrollHeight - 2

  if (atEnd) {
    return window.innerHeight
  }

  return Math.max(_highestLine(), Math.min(READING_LINE, window.innerHeight * READING_LINE_SHARE))
}

/**
 * Keeps the reader's place when they change the guide's format: as the form
 * is sent, its return address becomes the place they have scrolled to.
 *
 * @returns {void}
 */
function initGuidePlace () {
  const input = document.querySelector('[data-guide-place]')

  input?.form.addEventListener('submit', () => {
    const place = readerPlace(_placeMarks(), readingLine())

    if (place) {
      input.value = placeHref(place)
    }
  })
}

export { barSpace, initGuidePlace, placeHref, readerPlace, readingLine }
