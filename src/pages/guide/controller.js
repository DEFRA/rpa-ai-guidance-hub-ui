import Boom from '@hapi/boom'

import { SERVED_IMAGE_TYPES } from '../../constants/guide-images.js'
import { METRICS, SEARCH_RESULTS, SEARCHED_WHERE } from '../../constants/metrics.js'
import { statusCodes } from '../../constants/status-codes.js'
import { countMetric } from '../../infra/metrics.js'
import { relativeHref } from '../common/relative-href.js'
import * as guideSearchService from '../../services/guide-search.js'
import { findHeading, resolveAnchors, resolveImages, splitIntoSections } from '../../services/guide-sections.js'
import * as guidesService from '../../services/guides.js'
import * as linkPagesService from '../../services/link-pages.js'
import { LINK_CHOSEN } from './links/controller.js'
import * as usersService from '../../services/users.js'
import { guideAssetHref } from './asset-href.js'
import { BOOKMARKED } from './bookmark/controller.js'
import { getContentsWidth } from './contents-width.js'
import { getGuideFormat, setGuideFormat } from './format.js'
import { isInformationShown, setInformationShown } from './information.js'
import { getReadingWidth, setReadingWidth } from './reading-width.js'
import { buildInfoRows, GuideViewModel } from './view-model.js'

const GUIDE_VIEW = 'guide/page.njk'
const FALLBACK_RETURN_URL = '/hub'
const ONE_YEAR_IN_SECONDS = 31536000

// The `from` the guide's own search box sends, so its searches can be told
// from a hub result's link, which brings its words too (page.njk); and the
// `from` of the guide's links after one, which keep it from being counted as
// a search again, and from being taken for a hub result's (`pageHref`).
const FROM_GUIDE_SEARCH = 'guide'
const FROM_GUIDE_PAGE = 'guide-page'
const ALLOWED_ASSET_CONTENT_TYPES = new Set(SERVED_IMAGE_TYPES.values())

/**
 * @private
 * @param {import('../../services/guide-sections.js').GuideSection[]} sections
 * @param {unknown} anchor - The `section` query parameter: a heading's anchor
 *   as the hub knows it, as links from elsewhere name it; or, for a heading the
 *   hub gives none, its anchor on the page
 * @returns {{slug: string, page: number}|null} The heading's anchor on the
 *   page, and the number of the page that has it; null when the guide has none
 *   by that anchor
 */
function _headingNamed (sections, anchor) {
  if (typeof anchor !== 'string') {
    return null
  }

  const heading = findHeading(sections, anchor)

  if (heading) {
    return heading
  }

  const index = sections.findIndex(section => section.slug === anchor || section.headingIds.includes(anchor))

  return index === -1 ? null : { slug: anchor, page: index + 1 }
}

/**
 * @private
 * @param {import('@hapi/hapi').Request} request
 * @returns {string} The address of this page, to come back to after the
 *   width form
 */
function _currentUrl (request) {
  return `${request.url.pathname}${request.url.search}`
}

/**
 * @private
 * @param {{versionId: string}|null} found - The search's answer
 * @param {{latestVersion: {id: string}|null}} guide
 * @returns {Object|null} The answer, if it is of the version the page shows;
 *   else none, as when the search could not answer: a version saved between
 *   the page's reads would place the matches in the wrong text
 */
function _ofVersionShown (found, guide) {
  return found?.versionId === guide.latestVersion?.id ? found : null
}

/**
 * @private
 * @param {import('@hapi/hapi').Request} request
 * @returns {boolean} Whether the words came from the guide's own search box,
 *   not a hub result's link
 */
function _searchedHere (request) {
  return request.query.from === FROM_GUIDE_SEARCH
}

/**
 * @private
 * @param {import('@hapi/hapi').Request} request
 * @returns {boolean} Whether the words were searched for in the guide itself,
 *   at this page or one before it
 */
function _searchedInGuide (request) {
  return _searchedHere(request) || request.query.from === FROM_GUIDE_PAGE
}

/**
 * @private
 * Counts the guide's being read: in the format and at the width it was shown
 * in, and whether it was reached with a hub search's words.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {Object} options
 * @param {string} options.format
 * @param {string} options.readingWidth
 * @param {string} options.words
 */
function _countView (request, options) {
  countMetric(METRICS.GUIDE_VIEWED, {
    Format: options.format,
    Width: options.readingWidth,
    FromSearch: String(Boolean(options.words) && !_searchedInGuide(request))
  })
}

/**
 * @private
 * Counts a search made in the guide's own search box, and whether it found
 * anything. One the search could not answer is not counted, as in the hub.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {string} words
 * @param {{sections: Array<{matches: Array<Object>}>}|null} found - Of the
 *   version shown (`_ofVersionShown`)
 */
function _countGuideSearch (request, words, found) {
  if (!words || !_searchedHere(request)) {
    return
  }

  if (!found) {
    return
  }

  const matched = found.sections.some(section => section.matches.length > 0)

  countMetric(METRICS.SEARCH_PERFORMED, {
    Where: SEARCHED_WHERE.IN_GUIDE,
    Results: matched ? SEARCH_RESULTS.SOME : SEARCH_RESULTS.NONE
  })
}

/**
 * @private
 * @param {unknown} q - The `q` query parameter
 * @returns {string} The words to search the guide for; empty for none
 */
function _wordsOf (q) {
  return typeof q === 'string' ? q.trim() : ''
}

/**
 * @private
 * @param {Array<{id: string, sectionId: string|null}>|null} pinned - The
 *   user's pins, guides and sections of guides, in their order
 * @param {string} guideId
 * @returns {{pinned: boolean, position: number|null}|null} Whether the whole
 *   guide is pinned, and where among the pins; null when the user's pins are
 *   not known, and the page offers no pin
 */
function _pinOf (pinned, guideId) {
  if (!pinned) {
    return null
  }

  const position = pinned.findIndex((pin) => pin.id === guideId && !pin.sectionId)

  return { pinned: position !== -1, position: position === -1 ? null : position }
}

/**
 * @private
 * @param {Array<{id: string, sectionId: string|null, section: string|null}>|null} pinned
 *   - The user's pins, guides and sections of guides, in their order
 * @param {string} guideId
 * @returns {Map<string, {position: number, sectionId: string, key: string}>|null}
 *   The guide's pinned sections by anchor, each with where it is among the
 *   pins; null when the user's pins are not known, and the page offers no pin
 */
function _pinnedSectionsOf (pinned, guideId) {
  if (!pinned) {
    return null
  }

  return new Map(pinned.flatMap((pin, position) => pin.id === guideId && pin.sectionId && pin.section
    ? [[pin.section, { position, sectionId: pin.sectionId, key: usersService.pinKey(pin) }]]
    : []))
}

/**
 * Show a guide, whole or a section at a time as the user chose, with its
 * contents and what the guide is about. `?section=` names a heading, and in
 * the stepper the page that has it is shown; the guide never sends the reader
 * on, so the browser keeps a link's fragment.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 * @throws {Boom.Boom} 404 when there is no such guide, or it has no content
 */
async function getGuidePage (request, h) {
  const { guideId } = request.params
  const words = _wordsOf(request.query.q)
  const fetchStarted = performance.now()

  const [
    guide,
    content,
    pinned,
    cases,
    format,
    readingWidth,
    contentsWidth,
    informationShown,
    found,
    listedLinks
  ] = await Promise.all([
    guidesService.getGuideById(guideId),
    guidesService.getGuideContent(guideId),
    usersService.pinnedOf(request),
    usersService.casesOf(request),
    getGuideFormat(request),
    getReadingWidth(request),
    getContentsWidth(request),
    isInformationShown(request),
    words ? guideSearchService.matchesInGuide(guideId, words) : null,
    linkPagesService.listedLinksOf(request, guideId)
  ])
  const fetchMs = performance.now() - fetchStarted

  const split = content ? splitIntoSections(content.markdown) : []

  if (!guide || split.length === 0) {
    throw Boom.notFound()
  }

  // Every view counts as opening the guide: a direct link can name a section,
  // so its address doesn't tell an opening from moving between its parts.
  await usersService.recordOpened(request, guide.id)

  _countView(request, { format, readingWidth, words })
  const foundHere = _ofVersionShown(found, guide)

  _countGuideSearch(request, words, foundHere)

  // The page's times are recorded once it has been sent (guide-timing.js).
  request.app.guideTiming = { fetchMs, format }

  // In the traditional view every heading is on the page, so the guide's
  // links to them work as they are.
  const linked = format === 'stepper'
    ? resolveAnchors(split, page => GuideViewModel.pageHref(guideId, split[page - 1], words, _searchedInGuide(request)))
    : split
  const sections = resolveImages(linked, href => guideAssetHref(href, guideId))

  const addressed = _headingNamed(sections, request.query.section)

  const viewModel = new GuideViewModel({
    guide,
    sections,
    pageNumber: addressed?.page ?? 1,
    addressed: addressed?.slug,
    readingWidth,
    contentsWidth,
    returnTo: _currentUrl(request),
    pin: _pinOf(pinned, guide.id),
    pinnedSections: _pinnedSectionsOf(pinned, guide.id),
    cases,
    bookmarked: request.yar.flash(BOOKMARKED)[0],
    linkChosen: request.yar.flash(LINK_CHOSEN)[0],
    format,
    infoRows: buildInfoRows(guide),
    informationShown,
    search: words ? { q: words, found: foundHere, inGuide: _searchedInGuide(request) } : null,
    linkPages: linkPagesService.linkPagesOf(listedLinks, guide, href => guideAssetHref(href, guideId))
  })

  return h
    .view(GUIDE_VIEW, viewModel)
    .code(statusCodes.HTTP_STATUS_OK)
}

/**
 * Remember the page width the user chose, then send them back to the page
 * they chose it on.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 */
async function postReadingWidth (request, h) {
  const { width, returnTo } = request.payload

  await setReadingWidth(request, width)

  return h.redirect(relativeHref(returnTo, FALLBACK_RETURN_URL))
}

/**
 * Remember how the user reads guides, whole or a section at a time, then send
 * them back to their place in the guide.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 */
async function postFormat (request, h) {
  const { format, returnTo } = request.payload

  await setGuideFormat(request, format)

  return h.redirect(relativeHref(returnTo, FALLBACK_RETURN_URL))
}

/**
 * Remember whether the user shows a guide's information under its title, then
 * send them back to the page they chose it on. With JavaScript the page has
 * changed already, and only the choice is sent.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 */
async function postInformation (request, h) {
  const { shown, returnTo } = request.payload

  await setInformationShown(request, shown)

  return h.redirect(relativeHref(returnTo, FALLBACK_RETURN_URL))
}

/**
 * Serve an image from a guide's content. The API names an asset by a hash
 * of its bytes, so the same name never changes and the browser can keep it.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 * @throws {Boom.Boom} 404 when there is no such asset, or it is not a
 *   raster image type we allow
 */
async function getGuideAsset (request, h) {
  const { guideId, name } = request.params
  const asset = await guidesService.getGuideAsset(guideId, name)

  const contentType = asset?.contentType?.split(';')[0].trim().toLowerCase()

  if (!asset || !ALLOWED_ASSET_CONTENT_TYPES.has(contentType)) {
    throw Boom.notFound()
  }

  return h
    .response(asset.body)
    .type(contentType)
    .header('x-content-type-options', 'nosniff')
    .header('content-security-policy', "default-src 'none'; sandbox")
    .header('cache-control', asset.cacheControl ?? `private, max-age=${ONE_YEAR_IN_SECONDS}, immutable`)
}

export {
  getGuideAsset,
  getGuidePage,
  postFormat,
  postInformation,
  postReadingWidth
}
