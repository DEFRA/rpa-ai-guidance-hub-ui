/**
 * Guidance API search response bodies.
 *
 * Single owner of every response shape the guidance API's hub search sends
 * (`rpa-ai-guidance-hub-api`, `GET /search/guides` and `GET /search/sections`),
 * so that no two tests can disagree about what upstream actually returns. Each
 * factory returns a fresh value - nothing here is shared mutable state.
 */

const QUERY_ID = '0f8fad5bd9cb469fa16570867728950e'

const TOO_MANY_MATCHES = 'Too many matches. Be more specific.'

/**
 * One section holding the words.
 *
 * @param {Object} [overrides] - Replaces any default field
 * @returns {Object}
 */
function sectionResult (overrides = {}) {
  return {
    guideId: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
    guideTitle: 'Countryside Stewardship final payments',
    sectionNumber: '4.2',
    heading: 'Claim rules',
    anchor: 'claim-rules',
    matches: 2,
    snippet: [
      { text: 'Check the ', match: false },
      { text: 'claim', match: true },
      { text: ' was made on time.', match: false }
    ],
    ...overrides
  }
}

/**
 * Body of `GET /search/sections` on 200.
 *
 * @param {Object} [options]
 * @param {Array<Object>} [options.results] - Defaults to one section
 * @param {number} [options.total] - Defaults to how many results there are
 * @returns {Object}
 */
function sectionSearchResponse (options = {}) {
  const results = options.results ?? [sectionResult()]

  return {
    queryId: QUERY_ID,
    total: options.total ?? results.length,
    results,
    tooManyMatches: false,
    message: null
  }
}

/**
 * Body of `GET /search/sections` on 200 when more sections match than the
 * search will give.
 *
 * @param {number} [total]
 * @returns {Object}
 */
function tooManySectionsResponse (total = 1500) {
  return {
    queryId: QUERY_ID,
    total,
    results: [],
    tooManyMatches: true,
    message: TOO_MANY_MATCHES
  }
}

/**
 * One guide in `GET /search/guides`'s results.
 *
 * @param {Object} [overrides] - Replaces any default field
 * @returns {Object}
 */
function guideResult (overrides = {}) {
  const sections = overrides.sections ?? [sectionResult()]

  return {
    guideId: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
    title: 'Countryside Stewardship final payments',
    titleSnippet: null,
    sectionTotal: sections.length,
    sections,
    ...overrides
  }
}

/**
 * One guide in `GET /search/guides`'s `titles`: a guide whose title the words
 * cover, its covered words marked.
 *
 * @param {Object} [overrides] - Replaces any default field
 * @returns {Object}
 */
function titleResult (overrides = {}) {
  const title = overrides.title ?? 'CS MA Claim - AB12 or OP3 Maximum Eligible Weight'

  return guideResult({
    guideId: '9b2f4c1a-5d3e-4a6b-8c7d-0e1f2a3b4c5d',
    title,
    titleSnippet: [
      { text: 'CS MA Claim', match: true },
      { text: title.slice('CS MA Claim'.length), match: false }
    ],
    sections: [],
    ...overrides
  })
}

/**
 * Body of `GET /search/guides` on 200.
 *
 * @param {Object} [options]
 * @param {Array<Object>} [options.results] - Defaults to one guide
 * @param {number} [options.total] - Defaults to how many results there are
 * @param {number} [options.sectionTotal] - Defaults to the sections of every
 *   guide in `results` and `titles`, each guide counted once
 * @param {Array<Object>} [options.titles] - The guides whose title the words
 *   cover; defaults to none
 * @param {number} [options.guideTotal] - Defaults to the guides in `results`
 *   and `titles`
 * @returns {Object}
 */
function guideSearchResponse (options = {}) {
  const results = options.results ?? [guideResult()]
  const titles = options.titles ?? []
  const every = new Map([...results, ...titles].map((result) => [result.guideId, result]))

  return {
    queryId: QUERY_ID,
    total: options.total ?? results.length,
    guideTotal: options.guideTotal ?? every.size,
    sectionTotal: options.sectionTotal ?? [...every.values()].reduce((sum, result) => sum + result.sectionTotal, 0),
    results,
    titles,
    tooManyMatches: false,
    message: null
  }
}

/**
 * Body of `GET /search/guides` on 200 when more sections match than the
 * search will give.
 *
 * @param {number} [sectionTotal]
 * @returns {Object}
 */
function tooManyGuidesResponse (sectionTotal = 1500) {
  return {
    queryId: QUERY_ID,
    total: 0,
    guideTotal: 0,
    sectionTotal,
    results: [],
    titles: [],
    tooManyMatches: true,
    message: TOO_MANY_MATCHES
  }
}

export {
  guideResult,
  guideSearchResponse,
  QUERY_ID,
  sectionResult,
  sectionSearchResponse,
  titleResult,
  tooManyGuidesResponse,
  tooManySectionsResponse
}
