import { guidanceApiClient } from './client.js'

/**
 * Search every guide for words, a page of guides at a time, each guide ranked
 * by its best section and given with its best few, and every guide whose
 * title the words cover.
 *
 * @param {Object} options
 * @param {string} options.words - Searched for, at most 500 characters
 * @param {number} [options.sections] - Each guide's sections to give, 1 to 20
 * @param {number} [options.limit] - Guides per page, 1 to 100
 * @param {number} [options.offset] - How many guides come before the page
 * @returns {Promise<{ok: boolean, status: number, data: any}>} - data is
 *   `{ queryId, total, guideTotal, sectionTotal, results, titles,
 *   tooManyMatches, message }`, each result and title `{ guideId, title,
 *   titleSnippet, sectionTotal, sections }`. When `titles` has just one, it is
 *   left out of `results` and `total`.
 * @throws {GuidanceApiError} - When response is not ok, such as a 502 when
 *   the search service is not available
 */
async function searchGuides (options) {
  return guidanceApiClient.request('/search/guides', {
    query: {
      q: options.words,
      sections: options.sections,
      limit: options.limit,
      offset: options.offset
    }
  })
}

/**
 * Search one guide's sections for words, the best matches first, a page at a
 * time.
 *
 * @param {Object} options
 * @param {string} options.words - Searched for, at most 500 characters
 * @param {string} options.guideId - The guide to search inside
 * @param {number} [options.limit] - Page size, 1 to 100
 * @param {number} [options.offset] - How many matches come before the page
 * @returns {Promise<{ok: boolean, status: number, data: any}>} - data is
 *   `{ queryId, total, results, tooManyMatches, message }`, each result
 *   `{ guideId, guideTitle, sectionNumber, heading, anchor, matches, snippet }`
 * @throws {GuidanceApiError} - When response is not ok, such as a 502 when
 *   the search service is not available
 */
async function searchSections (options) {
  return guidanceApiClient.request('/search/sections', {
    query: {
      q: options.words,
      guide: options.guideId,
      limit: options.limit,
      offset: options.offset
    }
  })
}

/**
 * The guides with titles like the words, the likest first.
 *
 * @param {string} words
 * @returns {Promise<{ok: boolean, status: number, data: any}>} - data is
 *   `{items: [{guideId, title}]}`
 * @throws {GuidanceApiError} - When response is not ok
 */
async function findGuidesByTitle (words) {
  return guidanceApiClient.request('/search/titles', { query: { q: words } })
}

export {
  findGuidesByTitle,
  searchGuides,
  searchSections
}
