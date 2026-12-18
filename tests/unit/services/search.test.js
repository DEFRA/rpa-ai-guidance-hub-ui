import nock from 'nock'

import * as searchApi from '../../fixtures/search-api.js'

import * as searchSectionsApi from '../../../src/infra/search-api/search.js'
import { searchGuide, searchGuides } from '../../../src/services/search.js'

const mockLoggerError = vi.hoisted(() => vi.fn())
const mockLoggerInfo = vi.hoisted(() => vi.fn())

vi.mock('../../../src/infra/logging/logger.js', () => ({
  createLogger: () => ({ error: mockLoggerError, info: mockLoggerInfo })
}))

const SEARCH_API_BASE_URL = process.env.SEARCH_API_BASE_URL

const unusable = (response) => ({ ...response, results: null })

beforeAll(() => {
  nock.disableNetConnect()
})

afterAll(() => {
  nock.enableNetConnect()
})

afterEach(() => {
  nock.cleanAll()
  mockLoggerError.mockClear()
  mockLoggerInfo.mockClear()
})

describe('#searchGuides', () => {
  test('asks for the page of guides, as an offset, with each guide\'s best three sections', async () => {
    const scope = nock(SEARCH_API_BASE_URL)
      .get('/v1/search')
      .query({ q: 'claim', group: 'document', sections: '3', limit: '10', offset: '20' })
      .reply(200, searchApi.documentSearchResponse())

    const found = await searchGuides({ words: 'claim', page: 3, perPage: 10 })

    expect(scope.isDone()).toBe(true)
    expect(found.unavailable).toBe(false)
    expect(found.results.map((guide) => guide.title)).toEqual(['Countryside Stewardship final payments'])
  })

  test('gives each guide as a link to it, and its sections as links to them, each with the words searched in it', async () => {
    const document = searchApi.documentResult({ sectionTotal: 25, documentId: 'g/1' })
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(200, searchApi.documentSearchResponse({ results: [document], total: 4, sectionTotal: 40 }))

    const found = await searchGuides({ words: 'claim', page: 1, perPage: 10 })

    expect(found).toEqual({
      unavailable: false,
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
    const title = searchApi.titleResult()
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(200, searchApi.documentSearchResponse({ results: [], titles: [title], documentTotal: 4 }))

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

  test('links within the hub, whatever the search service says the guide\'s url is', async () => {
    const document = searchApi.documentResult({ url: 'https://evil.example/' })
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(200, searchApi.documentSearchResponse({ results: [document] }))

    const { results } = await searchGuides({ words: 'claim', page: 1, perPage: 10 })

    expect(results[0].href).toBe('/guides/7c9e6679-7425-40de-944b-e07fc1f90ae7?q=claim')
  })

  test('says when there are too many matches to give', async () => {
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(200, searchApi.tooManyDocumentsResponse(1500))

    const found = await searchGuides({ words: 'the', page: 1, perPage: 10 })

    expect(found).toEqual({ unavailable: false, total: 0, documentTotal: 0, sectionTotal: 1500, tooManyMatches: true, results: [], titles: [] })
  })

  test('says search is unavailable, rather than throwing, when the service fails', async () => {
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(500)

    const found = await searchGuides({ words: 'claim', page: 1, perPage: 10 })

    expect(found).toEqual({ unavailable: true, total: 0, documentTotal: 0, sectionTotal: 0, tooManyMatches: false, results: [], titles: [] })
  })

  test('logs the search, not the words', async () => {
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(200, searchApi.documentSearchResponse({ total: 4 }))

    await searchGuides({ words: 'Jo Bloggs', page: 1, perPage: 10 })

    expect(mockLoggerInfo).toHaveBeenCalledWith(
      { event: { type: 'search_hub', outcome: 'success' } },
      'Searched the guides'
    )
  })

  test('does not log a search that failed as one that worked', async () => {
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(500)

    await searchGuides({ words: 'claim', page: 1, perPage: 10 })

    expect(mockLoggerInfo).not.toHaveBeenCalled()
  })

  test('does not log an unusable answer as a search', async () => {
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(200, unusable(searchApi.documentSearchResponse()))

    await searchGuides({ words: 'claim', page: 1, perPage: 10 })

    expect(mockLoggerInfo).not.toHaveBeenCalled()
  })

  test('logs the failure as a hub search', async () => {
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(500)

    await searchGuides({ words: 'claim', page: 1, perPage: 10 })

    expect(mockLoggerError).toHaveBeenCalledWith(
      expect.objectContaining({ event: { type: 'search_hub', outcome: 'failure' } }),
      'Search is unavailable'
    )
  })
})

describe('#searchGuide', () => {
  test('asks for the page of the guide\'s sections, as an offset', async () => {
    const scope = nock(SEARCH_API_BASE_URL)
      .get('/v1/search')
      .query({ q: 'claim', tag: 'g-1', limit: '10', offset: '20' })
      .reply(200, searchApi.searchResponse())

    const found = await searchGuide({ words: 'claim', guideId: 'g-1', page: 3, perPage: 10 })

    expect(scope.isDone()).toBe(true)
    expect(found.unavailable).toBe(false)
    expect(found.results.map((result) => result.title)).toEqual(['4.2 Claim rules'])
  })

  test('gives each section as a link to it in its guide, with the words searched in it, numbered where it has a number', async () => {
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(200, searchApi.searchResponse({ total: 25 }))

    const found = await searchGuide({ guideId: 'g-1', words: 'claim', page: 1, perPage: 10 })

    expect(found).toEqual({
      unavailable: false,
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
    const section = searchApi.sectionResult({ sectionNumber: null, heading: 'Introduction', anchor: '' })
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(200, searchApi.searchResponse({ results: [section] }))

    const { results } = await searchGuide({ guideId: 'g-1', words: 'claim', page: 1, perPage: 10 })

    expect(results[0].title).toBe('Introduction')
    expect(results[0].href).toBe('/guides/7c9e6679-7425-40de-944b-e07fc1f90ae7?q=claim#main-content')
  })

  test('links within the hub, whatever the search service says the section\'s url is', async () => {
    const section = searchApi.sectionResult({ url: 'https://evil.example/' })
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(200, searchApi.searchResponse({ results: [section] }))

    const { results } = await searchGuide({ guideId: 'g-1', words: 'claim', page: 1, perPage: 10 })

    expect(results[0].href).toBe('/guides/7c9e6679-7425-40de-944b-e07fc1f90ae7?section=claim-rules&q=claim#claim-rules')
  })

  test('says when there are too many matches to give', async () => {
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(200, searchApi.tooManyMatchesResponse(1500))

    const found = await searchGuide({ guideId: 'g-1', words: 'the', page: 1, perPage: 10 })

    expect(found).toEqual({ unavailable: false, total: 1500, tooManyMatches: true, results: [] })
  })

  test('says search is unavailable, rather than throwing, when the service fails', async () => {
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(500)

    const found = await searchGuide({ guideId: 'g-1', words: 'claim', page: 1, perPage: 10 })

    expect(found).toEqual({ unavailable: true, total: 0, tooManyMatches: false, results: [] })
  })

  test('logs the guide search, not the words', async () => {
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(200, searchApi.searchResponse({ total: 2 }))

    await searchGuide({ words: 'Jo Bloggs', guideId: 'g-1', page: 1, perPage: 10 })

    expect(mockLoggerInfo).toHaveBeenCalledWith(
      { event: { type: 'search_guide', reference: 'g-1', outcome: 'success' } },
      'Searched the guide'
    )
  })

  test('does not log an unusable answer as a guide search', async () => {
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(200, unusable(searchApi.searchResponse()))

    await searchGuide({ words: 'claim', guideId: 'g-1', page: 1, perPage: 10 })

    expect(mockLoggerInfo).not.toHaveBeenCalled()
  })

  test('logs the failure as a guide search', async () => {
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).reply(500)

    await searchGuide({ words: 'claim', guideId: 'g-1', page: 1, perPage: 10 })

    expect(mockLoggerError).toHaveBeenCalledWith(
      expect.objectContaining({ event: { type: 'search_guide', reference: 'g-1', outcome: 'failure' } }),
      'Search is unavailable'
    )
  })

  test('says search is unavailable when the service can\'t be reached', async () => {
    nock(SEARCH_API_BASE_URL).get('/v1/search').query(true).replyWithError('connect ECONNREFUSED')

    const found = await searchGuide({ guideId: 'g-1', words: 'claim', page: 1, perPage: 10 })

    expect(found.unavailable).toBe(true)
  })

  test('says search is unavailable when the service is too slow', async () => {
    // What fetch rejects with when the client's AbortSignal.timeout fires
    vi.spyOn(searchSectionsApi, 'searchSections').mockRejectedValue(new DOMException('The operation was aborted due to timeout', 'TimeoutError'))

    const found = await searchGuide({ guideId: 'g-1', words: 'claim', page: 1, perPage: 10 })

    expect(searchSectionsApi.searchSections).toHaveBeenCalled()
    expect(found.unavailable).toBe(true)
  })
})
