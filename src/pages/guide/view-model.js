import { CASE_TYPES, namedCases } from '../../constants/case-types.js'
import { TOP_OF_GUIDE } from '../../constants/top-of-guide.js'
import { bookmarkedSections } from '../../services/case-bookmarks.js'
import { NOT_SCHEME_SPECIFIC } from '../../services/reference-data.js'
import { caseGuidesHref } from '../common/case-guides-href.js'
import { formatIsoDate } from '../common/format-date.js'
import { versionTag } from '../common/version-tag.js'
import { CONTENTS_WIDTH } from './contents-width.js'
import { GUIDE_FORMATS } from './format.js'
import { READING_WIDTHS } from './reading-width.js'
import { countMatches } from './search-counts.js'

const UNTITLED = 'Untitled guide'
const NOT_PROVIDED = 'Not provided'
const TRADITIONAL = 'traditional'

// What parts a guide's title from the words many titles start with: a dash
// with a space either side, long or short, as authors type both.
const TITLE_DASH = / [–-] /

/**
 * @typedef {Object} InfoRow
 * @property {string} label
 * @property {string} text
 * @property {string} [href] - Only the owner's: a `mailto:` link
 */

/**
 * The guide's information, under its title: every row, named and in the
 * order of the upload journey's check answers page, as the milestone spike
 * has them.
 *
 * @param {Object} [guide]
 * @param {string|null} [guide.lastUpdated]
 * @param {Object} [guide.metadata] - What the guide's author said about it.
 *   The API sends the scheme, audience and system fields as display labels,
 *   and the scheme year as a number.
 * @returns {InfoRow[]} "Not provided" in each row the guide says nothing for
 */
function buildInfoRows ({ lastUpdated, metadata = {} } = {}) {
  return [
    _infoRow('Last modified date', formatIsoDate(lastUpdated)),
    _infoRow('Scheme', _schemesText(metadata.schemes)),
    _infoRow('Scheme year', metadata.schemeYear?.toString()),
    _ownerRow(metadata.owner),
    _infoRow('Purpose of guidance', metadata.goal),
    _infoRow('Required knowledge and training', metadata.requirements),
    _infoRow('Systems', _listText(metadata.systems)),
    _infoRow('Who is this guidance for?', _listText(metadata.audience))
  ]
}

/**
 * @private
 * @param {string} label
 * @param {string|null} [text]
 * @returns {InfoRow}
 */
function _infoRow (label, text) {
  return { label, text: text || NOT_PROVIDED }
}

/**
 * @private
 * @param {string[]} [values]
 * @returns {string|null} Null when there are no values
 */
function _listText (values) {
  return values?.length > 0 ? values.join(', ') : null
}

/**
 * @private
 * @param {string[]} [schemes]
 * @returns {string|null} "Not scheme-specific" for a guide with none, which
 *   is what it was uploaded as; null when it does not say
 */
function _schemesText (schemes) {
  return schemes?.length === 0 ? NOT_SCHEME_SPECIFIC : _listText(schemes)
}

/**
 * @private
 * @param {string} [owner]
 * @returns {InfoRow} A link to email the owner, when the guide names one
 */
function _ownerRow (owner) {
  return owner
    ? { label: 'Owner email', text: owner, href: `mailto:${encodeURIComponent(owner)}` }
    : _infoRow('Owner email', null)
}

/**
 * The contents list. In the traditional view every section is on the page,
 * so each entry goes to its heading and none is current; in the stepper each
 * section is a page of its own.
 *
 * @private
 * @param {import('../../services/guide-sections.js').GuideSection[]} sections
 * @param {number} pageNumber
 * @param {boolean} isTraditional
 * @param {(page: number) => string} href - The address of a page
 * @returns {Array<{title: string, href: string, anchor: string, section: string, isCurrent: boolean, subheadings: Array<{title: string, href: string, anchor: string, section: string}>}>}
 *   Each entry with the anchor of the heading it goes to on the page, and the
 *   anchor the stepper's `section` names it by, for the scripts that follow
 *   the reader and take them to a copied address (guide-contents.js). The two
 *   can differ, as the hub numbers repeated headings differently from the
 *   page. None for a section without a heading
 */
function _contents (sections, pageNumber, isTraditional, href) {
  return sections.map((section, index) => {
    const isCurrent = !isTraditional && index + 1 === pageNumber
    const isOnThePage = isTraditional || isCurrent

    return {
      title: section.title,
      href: isTraditional ? _headingHref(section.slug) : href(index + 1),
      anchor: section.slug ?? '',
      section: section.sectionAnchor ?? section.slug ?? '',
      isCurrent,
      // On the page already, a heading's link need only scroll to it.
      subheadings: (section.subheadings ?? []).map(subheading => ({
        title: subheading.title,
        href: `${isOnThePage ? '' : href(index + 1)}#${subheading.slug}`,
        anchor: subheading.slug,
        section: section.headingSectionAnchors[section.headingIds.indexOf(subheading.slug)] ?? subheading.slug
      }))
    }
  })
}

/**
 * @private
 * @param {string|null} slug - A section's heading's anchor
 * @returns {string} A link to the heading on this page, or to the top of the
 *   guide for a section without one
 */
function _headingHref (slug) {
  return `#${slug || TOP_OF_GUIDE}`
}

/**
 * @private
 * @param {number} count
 * @param {string} one
 * @param {string} many
 * @returns {string} The count, and the word for that many
 */
function _counting (count, one, many) {
  return `${count} ${count === 1 ? one : many}`
}

/**
 * @private
 * @param {string} words
 * @param {import('./search-counts.js').Counted|null} counted - Null when the
 *   search could not answer
 * @returns {string} What the search found, as the page says it
 */
function _searchStatus (words, counted) {
  if (counted === null) {
    return 'Search is not available'
  }
  if (counted.total === 0) {
    return `No matches for ${words}`
  }
  return `${_counting(counted.total, 'match', 'matches')} in ${_counting(counted.byEntry.size, 'section', 'sections')}`
}

/**
 * @private
 * @param {import('../../services/guide-sections.js').GuideSection[]} sections
 * @returns {Map<string, string>} The id each heading that starts a section
 *   has on the page, by the anchor the hub knows it by: the two can differ,
 *   as the page numbers repeated headings among all of its own
 */
function _pageIds (sections) {
  return new Map(sections.flatMap(section => [
    ...(section.sectionAnchor ? [[section.sectionAnchor, section.slug]] : []),
    ...section.headingSectionAnchors.flatMap((anchor, at) => anchor ? [[anchor, section.headingIds[at]]] : [])
  ]))
}

/**
 * @private
 * @param {{sections: Array<{anchor: string|null, matches: Array<Object>}>}} found
 *   - The search's answer
 * @param {Map<string, string>} pageIds - As `_pageIds` gives them
 * @returns {Array<{anchor: string, start: number, end: number, text: string}>}
 *   Every match, in order, for the page's script to place, each by the id
 *   its section's heading has on the page: empty for an Introduction
 */
function _handedOver (found, pageIds) {
  const onThePage = anchor => anchor === null ? '' : pageIds.get(anchor)

  return found.sections.flatMap(({ anchor, matches }) => {
    const id = onThePage(anchor)

    return id === undefined ? [] : matches.map(match => ({ anchor: id, ...match }))
  })
}

/**
 * @private
 * The search in the guide's part of the page: the form, what the search
 * found, and the contents with each entry's count.
 *
 * @param {Object} data
 * @param {string} data.guideId
 * @param {import('../../services/guide-sections.js').GuideSection[]} data.sections
 * @param {ReturnType<typeof _contents>} data.contents
 * @param {{q: string, found: Object|null}|null} data.search - The words, and
 *   the search's answer (null when it could not answer); null while not
 *   searching
 * @param {import('../../services/guide-sections.js').GuideSection|null} data.current
 *   - The page the stepper shows, which a search keeps; null for the whole
 *   guide
 */
function _searching ({ guideId, sections, contents, search, current }) {
  const entries = new Set(contents.flatMap(item => [item.section, ...item.subheadings.map(subheading => subheading.section)]))
  const counted = search?.found ? countMatches(sections, entries, search.found) : null
  const countOf = entry => ({ ...entry, count: counted.byEntry.get(entry.section) ?? 0, first: counted.firstOf.get(entry.section) ?? null })
  const pageIds = _pageIds(sections)
  // For the page's script, which marks the matches and steps between them.
  const forTheScript = counted?.total > 0 ? { matches: _handedOver(search.found, pageIds), sectionStarts: [...pageIds.values()] } : {}

  return {
    contents: counted ? contents.map(item => ({ ...countOf(item), subheadings: item.subheadings.map(countOf) })) : contents,
    search: search && { q: search.q, status: _searchStatus(search.q, counted), clearHref: GuideViewModel.pageHref(guideId, current), ...forTheScript },
    searchAction: `/guides/${encodeURIComponent(guideId)}`,
    searchSection: current?.sectionAnchor ?? current?.slug ?? null
  }
}

/**
 * @private
 * A guide's title as the browser's tab has it: the part that tells it from
 * other guides first, as a tab shows only a title's start.
 *
 * @param {string} title - `CS MA Claim – Existing 2026`
 * @returns {string} `Existing 2026 – CS MA Claim`; the title as it is when it
 *   has no dash
 */
function _tabTitle (title) {
  const [prefix, ...rest] = title.split(TITLE_DASH)

  return rest.length > 0 ? `${rest.join(' – ')} – ${prefix}` : title
}

/**
 * @private
 * The case a guide is bookmarked to, as the bar that repeats its title names
 * it. Of several, it says how many: the API does not say which is the latest,
 * and their order is the user's own.
 *
 * @param {Array<{type: string, ref: string, guides: Array<{id: string}>}>|null} cases - The
 *   user's; null when not known
 * @param {string} guideId
 * @returns {string|null} `Case W1234567`, or `2 cases`; null for none
 */
function _caseTag (cases, guideId) {
  const bookmarkedTo = (cases ?? []).filter(({ guides }) => guides.some(({ id }) => id === guideId))

  if (bookmarkedTo.length === 0) {
    return null
  }

  return bookmarkedTo.length === 1 ? namedCases(bookmarkedTo) : `${bookmarkedTo.length} cases`
}

/**
 * @private
 * A section just bookmarked, as the message that confirms it says so, with
 * the address of the Bookmarked guides page narrowed to the case, found among
 * the user's by its type and reference.
 *
 * @param {{type: string, ref: string, heading: string}} bookmarked
 * @param {Array<{key: string, type: string, ref: string}>} cases - The user's
 * @returns {{text: string, caseHref: string|null, caseName: string}} `caseHref` null when the
 *   case is not among them, as when it was removed since
 */
function _bookmarkAdded (bookmarked, cases) {
  const found = cases.find(({ type, ref }) => type === bookmarked.type && ref === bookmarked.ref)

  return {
    text: `‘${bookmarked.heading}’ bookmarked to ${CASE_TYPES[bookmarked.type].lower} ${bookmarked.ref}`,
    caseHref: found ? caseGuidesHref(found.key) : null,
    caseName: `${CASE_TYPES[bookmarked.type].short} ${bookmarked.ref}`
  }
}

/**
 * GuideViewModel - A guide, whole or a section at a time, with the page
 * furniture around it: byline, contents, the format and width controls,
 * previous and next links, and the guide's information.
 */
class GuideViewModel {
  /**
   * @param {Object} data
   * @param {import('../../services/guides.js').Guide} data.guide
   * @param {import('../../services/guide-sections.js').GuideSection[]} data.sections
   * @param {number} data.pageNumber - Already within 1..sections.length
   * @param {string} data.readingWidth
   * @param {number} [data.contentsWidth] - The contents pane's, in pixels
   * @param {string} data.returnTo - Where the width form sends the user back to
   * @param {{pinned: boolean, position: number|null}|null} [data.pin] - The
   *   guide among the user's pins, for its Pin guide button; null when not known
   * @param {Map<string, {position: number, sectionId: string, key: string}>|null} [data.pinnedSections]
   *   - The guide's sections among the user's pins, by anchor, for each
   *   heading's star; null when not known
   * @param {Array<object>|null} [data.cases] - The user's, each with the
   *   sections bookmarked to it; null when not known
   * @param {{guideId: string, type: string, ref: string, heading: string}} [data.bookmarked]
   *   - A section just bookmarked, to say so once
   * @param {string} data.format - One of `GUIDE_FORMATS`' values
   * @param {InfoRow[]} [data.infoRows] - The guide's information, under
   *   its title
   * @param {boolean} [data.informationShown] - Whether the user chose to show
   *   it
   * @param {{q: string, found: Object|null, inGuide?: boolean}|null} [data.search] - The words
   *   searched for in the guide, kept in the address of each of its pages, and
   *   the search's answer (null when it could not answer); null while not
   *   searching
   * @param {Array<import('../../constants/link-pages.js').LinkPage>} [data.linkPages] -
   *   The links that have the icon to their page beside them: a maintainer's
   * @param {{guideId: string, text: string}|null} [data.linkChosen] - Where a
   *   link goes now, just after a maintainer chose a guide for it
   */
  constructor ({ guide, sections, pageNumber, readingWidth, contentsWidth = CONTENTS_WIDTH.default, returnTo, pin = null, pinnedSections = null, cases = null, bookmarked, format, infoRows = [], informationShown = false, search = null, linkPages = [], linkChosen = null }) {
    const href = page => GuideViewModel.pageHref(guide.id, sections[page - 1], search?.q, search?.inGuide)
    const isTraditional = format === TRADITIONAL
    const adjacent = (page) => {
      const section = sections[page - 1]

      return section ? { href: href(page), labelText: section.title } : null
    }

    this.guideId = guide.id
    this.title = guide.title ?? UNTITLED
    this.tabTitle = _tabTitle(this.title)
    this.caseTag = _caseTag(cases, guide.id)
    this.version = versionTag(guide.latestVersion?.versionNumber)
    this.lastUpdated = formatIsoDate(guide.lastUpdated)
    this.sections = sections
    this.section = sections[pageNumber - 1] ?? null
    this.pageNumber = pageNumber
    this.totalPages = sections.length
    // How far through the guide the reader is, by page count.
    this.progressPercentage = sections.length === 0 ? 0 : Math.round(pageNumber / sections.length * 100)
    const contents = _contents(sections, pageNumber, isTraditional, href)
    Object.assign(this, _searching({ guideId: guide.id, sections, contents, search, current: isTraditional ? null : this.section }))
    const bookmarkedTo = bookmarkedSections(cases ?? [], guide.id)
    // By the anchor the hub knows the section by, which is not always the
    // heading's anchor on the page (`slug`).
    const bookmarkOf = (anchor, slug) => anchor
      ? {
          href: `/guides/${encodeURIComponent(guide.id)}/bookmark?section=${encodeURIComponent(anchor)}`,
          bookmarkedTo: bookmarkedTo.get(anchor) ?? null,
          pin: pinnedSections && { guideId: guide.id, section: anchor, anchor: slug, returnTo, pinned: pinnedSections.get(anchor) ?? null }
        }
      : null

    // Every section is on the page. In the stepper the others are hidden until
    // the browser's find-in-page reaches into one. Each heading the hub gives a
    // section ID has its star, which pins its section, and its bookmark
    // control; one in a quote or a list has neither.
    this.pages = sections.map((section, index) => ({
      pageNumber: index + 1,
      href: href(index + 1),
      section,
      bookmark: bookmarkOf(section.sectionAnchor, section.slug),
      headingBookmarks: section.headingSectionAnchors.map((anchor, at) => bookmarkOf(anchor, section.headingIds[at])),
      isCurrent: index + 1 === pageNumber,
      isShown: isTraditional || index + 1 === pageNumber,
      progressPercentage: Math.round((index + 1) / sections.length * 100),
      previous: adjacent(index),
      next: adjacent(index + 2)
    }))
    this.previous = adjacent(pageNumber - 1)
    this.next = adjacent(pageNumber + 1)
    this.readingWidth = readingWidth
    this.readingWidths = READING_WIDTHS
    // The contents column's width, which its handle can change, and the
    // limits it changes within.
    this.contentsWidth = contentsWidth
    this.contentsWidthLimits = CONTENTS_WIDTH
    this.returnTo = returnTo
    this.pin = pin
    this.bookmarkAdded = bookmarked?.guideId === guide.id ? _bookmarkAdded(bookmarked, cases ?? []) : null
    this.infoRows = infoRows
    this.informationShown = informationShown
    this.linkPages = linkPages
    this.linkChosen = linkChosen?.guideId === guide.id ? linkChosen.text : null
    this.format = format
    this.formats = GUIDE_FORMATS.map(option => ({ ...option, isChosen: option.value === format }))
    // Where changing the format takes the reader: the page the address names,
    // at its heading. Each format reads the part it needs: the stepper the
    // page, the traditional view the heading.
    const heading = this.section?.slug ? `#${this.section.slug}` : ''
    this.place = `${href(pageNumber)}${heading}`
  }

  /**
   * A page of the guide in the stepper: the guide's own address, naming the
   * page's section by its anchor - the hub's, or, for a heading the hub gives
   * none, the heading's on the page. Just the guide's own address for a first
   * section without a heading of its own.
   *
   * @param {string} guideId
   * @param {import('../../services/guide-sections.js').GuideSection} [section]
   * @param {string} [words] - Words searched for in the guide, kept as `q`
   * @param {boolean} [inGuide] - Whether they were searched for in the guide
   *   itself, kept as `from`, so a page's views are not taken for a hub
   *   search's
   * @returns {string}
   */
  static pageHref (guideId, section, words, inGuide = false) {
    const anchor = section?.sectionAnchor ?? section?.slug
    const parts = [
      ...(anchor ? [`section=${encodeURIComponent(anchor)}`] : []),
      ...(words ? [`q=${encodeURIComponent(words)}`] : []),
      ...(words && inGuide ? ['from=guide-page'] : [])
    ]
    const query = parts.length > 0 ? `?${parts.join('&')}` : ''

    return `/guides/${encodeURIComponent(guideId)}${query}`
  }
}

export {
  buildInfoRows,
  GuideViewModel
}
