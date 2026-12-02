import * as guidanceApiSearch from '../../../fixtures/guidance-api-search.js'

import { guidanceApiClient } from '../../../../src/infra/guidance-api/client.js'
import { findGuidesByTitle, searchGuides, searchSections } from '../../../../src/infra/guidance-api/search.js'

vi.mock('../../../../src/infra/guidance-api/client.js', () => ({
  guidanceApiClient: { request: vi.fn() }
}))

beforeEach(() => {
  vi.resetAllMocks()
})

describe('#searchGuides', () => {
  test('searches every guide for the words, a page of guides at a time', async () => {
    const body = guidanceApiSearch.guideSearchResponse()
    guidanceApiClient.request.mockResolvedValue({ ok: true, status: 200, data: body })

    const result = await searchGuides({ words: 'claim rules', sections: 3, limit: 10, offset: 20 })

    expect(guidanceApiClient.request).toHaveBeenCalledWith('/search/guides', {
      query: { q: 'claim rules', sections: 3, limit: 10, offset: 20 }
    })
    expect(result).toEqual({ ok: true, status: 200, data: body })
  })
})

describe('#searchSections', () => {
  test('searches one guide\'s sections for the words, a page at a time', async () => {
    const body = guidanceApiSearch.sectionSearchResponse()
    guidanceApiClient.request.mockResolvedValue({ ok: true, status: 200, data: body })

    const result = await searchSections({ words: 'claim', guideId: 'g-1', limit: 10, offset: 0 })

    expect(guidanceApiClient.request).toHaveBeenCalledWith('/search/sections', {
      query: { q: 'claim', guide: 'g-1', limit: 10, offset: 0 }
    })
    expect(result).toEqual({ ok: true, status: 200, data: body })
  })
})

describe('#findGuidesByTitle', () => {
  test('finds the guides with titles like the words', async () => {
    const body = { items: [{ guideId: 'g-1', title: 'Claim rules' }] }
    guidanceApiClient.request.mockResolvedValue({ ok: true, status: 200, data: body })

    const result = await findGuidesByTitle('claim rules')

    expect(guidanceApiClient.request).toHaveBeenCalledWith('/search/titles', {
      query: { q: 'claim rules' }
    })
    expect(result).toEqual({ ok: true, status: 200, data: body })
  })
})
