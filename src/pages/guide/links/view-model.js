/** What each kind of link names, as the page calls it. */
const TARGETS = new Map([
  ['word-document', 'Word document'],
  ['document-id', 'Document'],
  ['folder', 'Folder']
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
    const target = TARGETS.get(link.kind) ?? 'Document'
    const name = link.fileName ?? link.link

    this.pageTitle = 'Where this link goes'
    this.backHref = `/guides/${encodeURIComponent(guideId)}`
    this.text = link.text
    this.target = target
    this.name = name
    this.goesTo = link.goesTo
      ? { text: link.goesTo.title ?? 'A guide in the hub', href: `/guides/${encodeURIComponent(link.goesTo.guideId)}`, newTab: false }
      : { text: name, href: link.link, newTab: true }
    this.why = link.goesTo
      ? `A version of that guide came from this ${target}`
      : `No guide in the hub came from this ${target}`
    this.reach = `A choice for this link would change ${_counting(link.reach.links, 'link')} in ${_counting(link.reach.guides, 'guide')}.`
  }
}

export {
  LinkViewModel
}
