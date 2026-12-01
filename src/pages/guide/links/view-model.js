/** What each kind of link names, as the page calls it: as a label, and in a sentence. */
const TARGETS = new Map([
  ['word-document', { label: 'Word document', noun: 'Word document' }],
  ['document-id', { label: 'Document', noun: 'document' }],
  ['folder', { label: 'Folder', noun: 'folder' }]
])

/** Where a choice is made on the page, for its error to link to. */
const CHOICE_FIELD = 'guideId'

/** Where guides are searched for, for an error to link to when none is offered. */
const SEARCH_FIELD = 'link-guide-search'

/**
 * @private
 * @param {number} count
 * @param {string} one
 * @returns {string} `count`, and `one` or its plural
 */
function _counting (count, one) {
  return `${count} ${one}${count === 1 ? '' : 's'}`
}

/**
 * @private
 * @param {{because: string}|null} goesTo - The guide a link goes to, if any
 * @param {{noun: string}} target - What the link names
 * @returns {string} Why it goes there
 */
function _why (goesTo, target) {
  if (!goesTo) {
    return 'Nothing sends it to a guide in the hub'
  }

  return goesTo.because === 'choice' ? 'A maintainer chose this guide' : `A version of that guide came from this ${target.noun}`
}

/**
 * @private
 * @param {string} sentence
 * @returns {string} The sentence, to follow other words: its first letter in
 *   lower case, and no other
 */
function _inSentence (sentence) {
  return `${sentence.charAt(0).toLowerCase()}${sentence.slice(1)}`
}

/**
 * @private
 * @param {{guideId: string, title: string|null}|null} guide - The guide in the
 *   hub a link goes to, if any
 * @param {string} name - The name of what the link names
 * @param {string} address - The link as written
 * @returns {{text: string, href: string, newTab: boolean}} Where the link goes:
 *   the guide, or else the link's own address, in a new tab
 */
function _place (guide, name, address) {
  return guide
    ? { text: guide.title ?? 'A guide in the hub', href: `/guides/${encodeURIComponent(guide.guideId)}`, newTab: false }
    : { text: name, href: address, newTab: true }
}

/**
 * @private
 * @param {string|null} error - Why a choice was refused, if it was
 * @param {string|null} field - The id of the field to correct it in; none
 *   when no choice can be made
 * @returns {Array<{text: string, href?: string}>} The page's error summary
 */
function _errorList (error, field) {
  if (!error) {
    return []
  }

  return [field ? { text: error, href: `#${field}` } : { text: error }]
}

/**
 * A link's page.
 */
class LinkViewModel {
  /**
   * @param {{guideId: string, linkId: string}} params - The page's own
   * @param {{kind: string, text: string, link: string, fileName: string|null, goesTo: {guideId: string, title: string|null, because: string}|null, reach: {links: number, guides: number}}} link
   *   - The guidance API's answer
   * @param {{q: string, error?: string}} choosing - The words searched for, and
   *   why a choice was refused
   */
  constructor ({ guideId, linkId }, link, { q, error }) {
    const target = TARGETS.get(link.kind) ?? TARGETS.get('document-id')
    const name = link.fileName ?? link.link

    this.pageTitle = 'Where this link goes'
    this.backHref = `/guides/${encodeURIComponent(guideId)}`
    this.pageHref = `/guides/${encodeURIComponent(guideId)}/links/${encodeURIComponent(linkId)}`
    this.text = link.text
    this.target = target.label
    this.name = name
    this.goesTo = _place(link.goesTo, name, link.link)
    this.why = _why(link.goesTo, target)
    this.chosen = link.goesTo?.because === 'choice'
    this.withoutChoice = this.chosen
      ? { ..._place(link.matched, name, link.link), why: _inSentence(_why(link.matched, target)) }
      : null
    this.reach = `A choice for this link would change ${_counting(link.reach.links, 'link')} in ${_counting(link.reach.guides, 'guide')}.`
    // A guide that came from the link's document cannot be overridden.
    this.canChoose = link.goesTo?.because !== 'source-link'
    this.q = q
    this.choiceField = CHOICE_FIELD
    this.searchField = SEARCH_FIELD
    this.error = error ?? null
    this.errorList = _errorList(this.error, null)
    this.guides = []
    this.searchUnavailable = false
  }

  /**
   * @param {Array<{guideId: string, title: string}>|null} found - The guides
   *   with titles like the words searched for; null when search cannot answer
   * @returns {LinkViewModel} This page, offering them
   */
  withGuides (found) {
    this.searchUnavailable = found === null
    this.guides = (found ?? []).map(guide => ({ value: guide.guideId, text: guide.title }))
    this.errorList = _errorList(this.error, this.guides.length ? CHOICE_FIELD : SEARCH_FIELD)

    return this
  }
}

export {
  LinkViewModel
}
