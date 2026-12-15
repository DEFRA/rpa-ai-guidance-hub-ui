/**
 * @module The icon beside each of a guide's links to a Word document or a
 * folder, which opens the link's own page: where it goes now. Shared by the
 * server-drawn guide and the viewer, so both draw it beside the same links. A
 * link is found by its address and its words, not its place, so the two
 * renderers and the API need not agree on how many links come before it.
 */

/** The start of the icon's name, which then gives the link's words. */
const LINK_PAGE_NAME = 'Where this link goes'

const ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}

// A pen on a page, drawn by the stylesheet's colour.
const ICON = '<svg class="app-link-page-icon" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 4.5H5a1 1 0 0 0-1 1V15a1 1 0 0 0 1 1h9.5a1 1 0 0 0 1-1v-4"/><path d="m14.5 3.25 2.25 2.25-6.5 6.5-3 .75.75-3z"/></svg>'

/**
 * @typedef {Object} LinkPage
 * @property {string} href - The link's address, as the guide's content gives it
 * @property {string} text - The link's words
 * @property {string|null} picture - The address of the picture it holds, as
 *   the page draws it; it tells apart links with no words
 * @property {string} page - The address of the link's own page
 */

/**
 * @private
 * @param {string} text
 * @returns {string}
 */
function _escape (text) {
  return String(text).replaceAll(/[&<>"']/g, character => ESCAPES[character])
}

/**
 * @private
 * @param {string} href
 * @param {string} words
 * @param {string|null|undefined} picture
 * @returns {string} The address and the words, their spaces collapsed, as the
 *   API gives a link's words; for a link with none, the picture it holds
 */
function _key (href, words, picture) {
  const collapsed = words.split(/\s+/).filter(Boolean).join(' ')
  const meaning = collapsed || `picture ${picture ?? ''}`

  return `${href}\n${meaning}`
}

/**
 * @param {LinkPage[]} linkPages
 * @returns {(href: string, words: string, picture?: string) => LinkPage|undefined}
 *   The page of a link drawn with that address and those words, or that
 *   picture, wherever it is
 */
function linkPageFinder (linkPages) {
  const byLink = new Map(linkPages.map(linkPage => [_key(linkPage.href, linkPage.text, linkPage.picture), linkPage]))

  return (href, words, picture) => byLink.get(_key(href, words, picture))
}

/**
 * @param {LinkPage} linkPage
 * @returns {string} The icon that opens the link's page, named for the link
 */
function linkPageIconHtml (linkPage) {
  const name = linkPage.text ? `${LINK_PAGE_NAME}: ${linkPage.text}` : LINK_PAGE_NAME

  return `<a class="govuk-link app-link-page" href="${_escape(linkPage.page)}">${ICON}<span class="govuk-visually-hidden">${_escape(name)}</span></a>`
}

export {
  LINK_PAGE_NAME,
  linkPageFinder,
  linkPageIconHtml
}
