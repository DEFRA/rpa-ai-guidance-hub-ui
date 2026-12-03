/**
 * @module The names of the metrics the service emits, and of their
 * dimensions. Dimensions only ever hold a handful of values: never a user, a
 * guide, a case or what was searched for.
 */

const METRICS = Object.freeze({
  PIN_ADDED: 'PinAdded',
  PIN_REMOVED: 'PinRemoved',
  CASE_BOOKMARK_ADDED: 'CaseBookmarkAdded',
  CASE_BOOKMARK_REMOVED: 'CaseBookmarkRemoved',
  GUIDE_VIEWED: 'GuideViewed',
  SEARCH_PERFORMED: 'SearchPerformed',
  GUIDE_PAGE_DURATION: 'GuidePageDuration',
  GUIDE_CONTENT_FETCH_DURATION: 'GuideContentFetchDuration',
  GUIDE_RENDER_DURATION: 'GuideRenderDuration'
})

// Where a search was made: the hub's boxes, the hub's box for one guide, or
// a guide's own search box.
const SEARCHED_WHERE = Object.freeze({
  HUB: 'hub',
  GUIDE_SCOPED: 'guide_scoped',
  IN_GUIDE: 'in_guide'
})

// Whether a search found anything.
const SEARCH_RESULTS = Object.freeze({
  SOME: 'some',
  NONE: 'none'
})

export {
  METRICS,
  SEARCH_RESULTS,
  SEARCHED_WHERE
}
