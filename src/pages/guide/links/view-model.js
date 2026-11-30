/** What each kind of link names, as the page calls it: as a label, and in a sentence. */
const TARGETS = new Map([
  ['word-document', { label: 'Word document', noun: 'Word document' }],
  ['document-id', { label: 'Document', noun: 'document' }],
  ['folder', { label: 'Folder', noun: 'folder' }]
])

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
 * A link's page.
 */
class LinkViewModel {
  /**
   * @param {string} guideId - The guide the link is in
   * @param {{kind: string, text: string, link: string, fileName: string|null, goesTo: {guideId: string, title: string|null}|null, reach: {links: number, guides: number}}} link
   *   - The guidance API's answer
   */
  constructor (guideId, link) {
    const target = TARGETS.get(link.kind) ?? TARGETS.get('document-id')
    const name = link.fileName ?? link.link

    this.pageTitle = 'Where this link goes'
    this.backHref = `/guides/${encodeURIComponent(guideId)}`
    this.text = link.text
    this.target = target.label
    this.name = name
    this.goesTo = link.goesTo
      ? { text: link.goesTo.title ?? 'A guide in the hub', href: `/guides/${encodeURIComponent(link.goesTo.guideId)}`, newTab: false }
      : { text: name, href: link.link, newTab: true }
    this.why = link.goesTo
      ? `A version of that guide came from this ${target.noun}`
      : 'Nothing sends it to a guide in the hub'
    this.reach = `A choice for this link would change ${_counting(link.reach.links, 'link')} in ${_counting(link.reach.guides, 'guide')}.`
  }
}

export {
  LinkViewModel
}
