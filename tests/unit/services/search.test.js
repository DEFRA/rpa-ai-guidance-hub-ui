import nock from 'nock'

import * as guidanceApiSearch from '../../fixtures/guidance-api-search.js'

import * as searchApi from '../../../src/infra/guidance-api/search.js'
import { searchGuide, searchGuides } from '../../../src/services/search.js'

const GUIDANCE_API_BASE_URL = process.env.GUIDANCE_API_BASE_URL

const QUERY_ID = guidanceApiSearch.QUERY_ID

beforeAll(() => {
  nock.disableNetConnect()
})

afterAll(() => {
  nock.enableNetConnect()
})

afterEach(() => {
  nock.cleanAll()
})

describe('#searchGuides', () => {
  test('asks the guidance API for the page of guides, as an offset, with each guide\'s best three sections', async () => {
    const scope = nock(GUIDANCE_API_BASE_URL)
      .get('/search/guides')
      .query({ q: 'claim', sections: '3', limit: '10', offset: '20' })
      .reply(200, guidanceApiSearch.guideSearchResponse())

    const found = await searchGuides({ words: 'claim', page: 3, perPage: 10 })

    expect(scope.isDone()).toBe(true)
    expect(found.unavailable).toBe(false)
    expect(found.results.map((guide) => guide.title)).toEqual(['Countryside Stewardship final payments'])
  })

  test('gives each guide as a link to it, and its sections as links to them, each with the words searched in it', async () => {
    const guide = guidanceApiSearch.guideResult({ sectionTotal: 25, guideId: 'g/1' })
    nock(GUIDANCE_API_BASE_URL).get('/search/guides').query(true).reply(200, guidanceApiSearch.guideSearchResponse({ results: [guide], total: 4, sectionTotal: 40 }))

    const found = await searchGuides({ words: 'claim', page: 1, perPage: 10 })

    expect(found).toEqual({
      unavailable: false,
      queryId: QUERY_ID,
      total: 4,
      documentTotal: 1,
      sectionTotal: 40,
      tooManyMatches: false,
      titles: [],
      results: [{
        id: 'g/1',
        title: 'Countryside Stewardship final payments',
        href: '/guides/g%2F1?q=claim',
        titleSnippet: null,
        sectionTotal: 25,
        sections: [{
          title: '4.2 Claim rules',
          href: '/guides/7c9e6679-7425-40de-944b-e07fc1f90ae7?section=claim-rules&q=claim#claim-rules',
          documentTitle: 'Countryside Stewardship final payments',
          matches: 2,
          snippet: [
            { text: 'Check the ', match: false },
            { text: 'claim', match: true },
            { text: ' was made on time.', match: false }
          ]
        }]
      }]
    })
  })

  test('gives every guide whose title the words cover, its title\'s words marked', async () => {
    const title = guidanceApiSearch.titleResult()
    nock(GUIDANCE_API_BASE_URL).get('/search/guides').query(true).reply(200, guidanceApiSearch.guideSearchResponse({ results: [], titles: [title], guideTotal: 4 }))

    const found = await searchGuides({ words: 'CS MA Claim', page: 1, perPage: 10 })

    expect(found.documentTotal).toBe(4)
    expect(found.titles).toEqual([{
      id: '9b2f4c1a-5d3e-4a6b-8c7d-0e1f2a3b4c5d',
      title: 'CS MA Claim - AB12 or OP3 Maximum Eligible Weight',
      href: '/guides/9b2f4c1a-5d3e-4a6b-8c7d-0e1f2a3b4c5d?q=CS%20MA%20Claim',
      titleSnippet: [
        { text: 'CS MA Claim', match: true },
        { text: ' - AB12 or OP3 Maximum Eligible Weight', match: false }
      ],
      sectionTotal: 0,
      sections: []
    }])
  })

  test('says when there are too many matches to give', async () => {
    nock(GUIDANCE_API_BASE_URL).get('/search/guides').query(true).reply(200, guidanceApiSearch.tooManyGuidesResponse(1500))

    const found = await searchGuides({ words: 'the', page: 1, perPage: 10 })

    expect(found).toEqual({ unavailable: false, queryId: QUERY_ID, total: 0, documentTotal: 0, sectionTotal: 1500, tooManyMatches: true, results: [], titles: [] })
  })

  test('says search is unavailable, rather than throwing, when the guidance API cannot search', async () => {
    nock(GUIDANCE_API_BASE_URL).get('/search/guides').query(true).reply(502)

    const found = await searchGuides({ words: 'claim', page: 1, perPage: 10 })

    expect(found).toEqual({ unavailable: true, total: 0, documentTotal: 0, sectionTotal: 0, tooManyMatches: false, results: [], titles: [] })
  })
})

describe('#searchGuide', () => {
  test('asks the guidance API for the page of the guide\'s sections, as an offset', async () => {
    const scope = nock(GUIDANCE_API_BASE_URL)
      .get('/search/sections')
      .query({ q: 'claim', guide: 'g-1', limit: '10', offset: '20' })
      .reply(200, guidanceApiSearch.sectionSearchResponse())

    const found = await searchGuide({ words: 'claim', guideId: 'g-1', page: 3, perPage: 10 })

    expect(scope.isDone()).toBe(true)
    expect(found.unavailable).toBe(false)
    expect(found.results.map((result) => result.title)).toEqual(['4.2 Claim rules'])
  })

  test('gives each section as a link to it in its guide, with the words searched in it, numbered where it has a number', async () => {
    nock(GUIDANCE_API_BASE_URL).get('/search/sections').query(true).reply(200, guidanceApiSearch.sectionSearchResponse({ total: 25 }))

    const found = await searchGuide({ guideId: 'g-1', words: 'claim', page: 1, perPage: 10 })

    expect(found).toEqual({
      unavailable: false,
      queryId: QUERY_ID,
      total: 25,
      tooManyMatches: false,
      results: [{
        title: '4.2 Claim rules',
        href: '/guides/7c9e6679-7425-40de-944b-e07fc1f90ae7?section=claim-rules&q=claim#claim-rules',
        documentTitle: 'Countryside Stewardship final payments',
        matches: 2,
        snippet: [
          { text: 'Check the ', match: false },
          { text: 'claim', match: true },
          { text: ' was made on time.', match: false }
        ]
      }]
    })
  })

  test('gives a section with no number its heading alone, and one with no anchor the top of its guide', async () => {
    const section = guidanceApiSearch.sectionResult({ sectionNumber: null, heading: 'Introduction', anchor: '' })
    nock(GUIDANCE_API_BASE_URL).get('/search/sections').query(true).reply(200, guidanceApiSearch.sectionSearchResponse({ results: [section] }))

    const { results } = await searchGuide({ guideId: 'g-1', words: 'claim', page: 1, perPage: 10 })

    expect(results[0].title).toBe('Introduction')
    expect(results[0].href).toBe('/guides/7c9e6679-7425-40de-944b-e07fc1f90ae7?q=claim#main-content')
  })

  test('says when there are too many matches to give', async () => {
    nock(GUIDANCE_API_BASE_URL).get('/search/sections').query(true).reply(200, guidanceApiSearch.tooManySectionsResponse(1500))

    const found = await searchGuide({ guideId: 'g-1', words: 'the', page: 1, perPage: 10 })

    expect(found).toEqual({ unavailable: false, queryId: QUERY_ID, total: 1500, tooManyMatches: true, results: [] })
  })

  test('says search is unavailable, rather than throwing, when the guidance API cannot search', async () => {
    nock(GUIDANCE_API_BASE_URL).get('/search/sections').query(true).reply(502)

    const found = await searchGuide({ guideId: 'g-1', words: 'claim', page: 1, perPage: 10 })

    expect(found).toEqual({ unavailable: true, total: 0, tooManyMatches: false, results: [] })
  })

  test('says search is unavailable when the guidance API can\'t be reached', async () => {
    nock(GUIDANCE_API_BASE_URL).get('/search/sections').query(true).replyWithError('connect ECONNREFUSED')

    const found = await searchGuide({ guideId: 'g-1', words: 'claim', page: 1, perPage: 10 })

    expect(found.unavailable).toBe(true)
  })

  test('says search is unavailable when the guidance API is too slow', async () => {
    // What fetch rejects with when the client's AbortSignal.timeout fires
    vi.spyOn(searchApi, 'searchSections').mockRejectedValue(new DOMException('The operation was aborted due to timeout', 'TimeoutError'))

    const found = await searchGuide({ guideId: 'g-1', words: 'claim', page: 1, perPage: 10 })

    expect(searchApi.searchSections).toHaveBeenCalled()
    expect(found.unavailable).toBe(true)
  })
})
