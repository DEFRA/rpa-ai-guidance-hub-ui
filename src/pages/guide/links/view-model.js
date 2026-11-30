/** What each kind of link names, as the page calls it: as a label, and in a sentence. */
const TARGETS = new Map([
  ['word-document', { label: 'Word document', noun: 'Word document' }],
  ['document-id', { label: 'Document', noun: 'document' }],
  ['folder', { label: 'Folder', noun: 'folder' }]
])

/** Where a choice is made on the page, for its error to link to. */
const CHOICE_FIELD = 'guideId'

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
    this.goesTo = link.goesTo
      ? { text: link.goesTo.title ?? 'A guide in the hub', href: `/guides/${encodeURIComponent(link.goesTo.guideId)}`, newTab: false }
      : { text: name, href: link.link, newTab: true }
    this.why = _why(link.goesTo, target)
    this.chosen = link.goesTo?.because === 'choice'
    this.withoutChoice = this.chosen && link.matched
      ? { text: link.matched.title ?? 'A guide in the hub', href: `/guides/${encodeURIComponent(link.matched.guideId)}`, why: _inSentence(_why(link.matched, target)) }
      : null
    this.reach = `A choice for this link would change ${_counting(link.reach.links, 'link')} in ${_counting(link.reach.guides, 'guide')}.`
    // A guide that came from the link's document cannot be overridden.
    this.canChoose = link.goesTo?.because !== 'source-link'
    this.q = q
    this.choiceField = CHOICE_FIELD
    this.errorList = error ? [{ text: error, href: `#${CHOICE_FIELD}` }] : []
    this.error = error ?? null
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

    return this
  }
}

export {
  LinkViewModel
}
