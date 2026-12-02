import * as searchApi from '../infra/guidance-api/search.js'
import { createLogger } from '../infra/logging/logger.js'
import { TOP_OF_GUIDE } from '../constants/top-of-guide.js'
import { guideSectionHref } from '../pages/common/guide-section-href.js'

const logger = createLogger()

/**
 * One section of a guide that has the words searched for.
 *
 * @typedef {Object} SearchResult
 * @property {string} title - The section's number and heading
 * @property {string} href - The section in its guide
 * @property {string} documentTitle - The guide's
 * @property {number} matches - How many times the section has the words
 * @property {Array<{text: string, match: boolean}>} snippet - The first
 *   sentence with the words, in parts, each the words or not
 */

/**
 * @typedef {Object} SearchResults
 * @property {boolean} unavailable - Search could not answer
 * @property {string} [queryId] - The search's, to join it to what is opened
 *   from it
 * @property {number} total - Every matching section, not just this page
 * @property {boolean} tooManyMatches - So many sections match that none are
 *   given
 * @property {SearchResult[]} results - This page's
 */

/**
 * One guide that has the words searched for, with its best sections.
 *
 * @typedef {Object} GuideResult
 * @property {string} id - The guide's
 * @property {string} title - The guide's
 * @property {string} href - The guide in the hub
 * @property {Array<{text: string, match: boolean}>|null} titleSnippet - Its
 *   title in parts, the words marked, when the words cover it; else null
 * @property {number} sectionTotal - Every one of its sections with the words
 * @property {SearchResult[]} sections - Its best few, best first
 */

/**
 * @typedef {Object} GuideResults
 * @property {boolean} unavailable - Search could not answer
 * @property {string} [queryId] - The search's, to join it to what is opened
 *   from it
 * @property {number} total - Every guide `results` pages through
 * @property {number} documentTotal - Every guide the words are in, in its
 *   sections or covering its title
 * @property {number} sectionTotal - Every matching section, in every guide
 * @property {boolean} tooManyMatches - So many sections match that none are
 *   given
 * @property {GuideResult[]} results - This page's
 * @property {GuideResult[]} titles - Every guide whose title the words cover,
 *   most covered first. Any whose sections have the words is among
 *   `results` too.
 */

/** How many of each guide's sections a page of guides shows. */
const SECTIONS_PER_GUIDE = 3

const UNAVAILABLE = Object.freeze({ unavailable: true, total: 0, tooManyMatches: false, results: [] })
const GUIDES_UNAVAILABLE = Object.freeze({ ...UNAVAILABLE, documentTotal: 0, sectionTotal: 0, titles: [] })

/**
 * @private
 * @param {{sectionNumber: string|null, heading: string}} section
 * @returns {string}
 */
function _title (section) {
  if (!section.sectionNumber) {
    return section.heading
  }

  return `${section.sectionNumber} ${section.heading}`
}

/**
 * The guide's own page in the UI, with the words searched in it. Made here
 * from the guide's id, so a result can only ever link within the hub.
 *
 * @private
 * @param {string} guideId
 * @param {string} words
 * @returns {string}
 */
function _guideHref (guideId, words) {
  const guide = encodeURIComponent(guideId)

  return `/guides/${guide}?q=${encodeURIComponent(words)}`
}

/**
 * The section in its guide, with the words searched in it: named as
 * `section` too, as pins and the side navigation link to one, so a stepper
 * guide opens on the page that has it. A section without an anchor, an
 * Introduction, goes to the top of the guide, where its search starts.
 *
 * @private
 * @param {{guideId: string, anchor: string}} section
 * @param {string} words
 * @returns {string}
 */
function _href (section, words) {
  if (!section.anchor) {
    return `${_guideHref(section.guideId, words)}#${TOP_OF_GUIDE}`
  }

  return guideSectionHref(section.guideId, section.anchor, { words })
}

/**
 * @private
 * @param {Object} section - The guidance API's
 * @param {string} words
 * @returns {SearchResult}
 */
function _toResult (section, words) {
  return {
    title: _title(section),
    href: _href(section, words),
    documentTitle: section.guideTitle,
    matches: section.matches,
    snippet: section.snippet
  }
}

/**
 * @private
 * @param {Object} guide - The guidance API's
 * @param {string} words
 * @returns {GuideResult}
 */
function _toGuideResult (guide, words) {
  return {
    id: guide.guideId,
    title: guide.title,
    href: _guideHref(guide.guideId, words),
    titleSnippet: guide.titleSnippet,
    sectionTotal: guide.sectionTotal,
    sections: guide.sections.map((section) => _toResult(section, words))
  }
}

/**
 * Search the guides for words, a page of guides at a time, each with its
 * best few sections. When search can't answer, that is said rather than
 * thrown, so the hub still works without it.
 *
 * @param {Object} options
 * @param {string} options.words
 * @param {number} options.page - From 1
 * @param {number} options.perPage - Guides
 * @returns {Promise<GuideResults>}
 */
async function searchGuides (options) {
  try {
    const { data } = await searchApi.searchGuides({
      words: options.words,
      sections: SECTIONS_PER_GUIDE,
      limit: options.perPage,
      offset: (options.page - 1) * options.perPage
    })

    const toGuide = (guide) => _toGuideResult(guide, options.words)

    return {
      unavailable: false,
      queryId: data.queryId,
      total: data.total,
      documentTotal: data.guideTotal,
      sectionTotal: data.sectionTotal,
      tooManyMatches: Boolean(data.tooManyMatches),
      results: data.results.map(toGuide),
      titles: data.titles.map(toGuide)
    }
  } catch (err) {
    logger.error({ err }, 'Search is unavailable')

    return GUIDES_UNAVAILABLE
  }
}

/**
 * Search one guide for words, a page of its sections at a time; as
 * `searchGuides`, saying rather than throwing when search can't answer.
 *
 * @param {Object} options
 * @param {string} options.words
 * @param {string} options.guideId
 * @param {number} options.page - From 1
 * @param {number} options.perPage - Sections
 * @returns {Promise<SearchResults>}
 */
async function searchGuide (options) {
  try {
    const { data } = await searchApi.searchSections({
      words: options.words,
      guideId: options.guideId,
      limit: options.perPage,
      offset: (options.page - 1) * options.perPage
    })

    return {
      unavailable: false,
      queryId: data.queryId,
      total: data.total,
      tooManyMatches: Boolean(data.tooManyMatches),
      results: data.results.map((section) => _toResult(section, options.words))
    }
  } catch (err) {
    logger.error({ err }, 'Search is unavailable')

    return UNAVAILABLE
  }
}

export {
  searchGuide,
  searchGuides
}
