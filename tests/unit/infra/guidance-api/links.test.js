import { constants as statusCodes } from 'node:http2'

import { guidanceApiClient } from '../../../../src/infra/guidance-api/client.js'
import * as linksApi from '../../../../src/infra/guidance-api/links.js'
import { guideLinksResponse, linkNowResponse } from '../../../fixtures/guidance-api.js'

vi.mock('../../../../src/infra/guidance-api/client.js', () => ({
  guidanceApiClient: { request: vi.fn() }
}))

describe('links infra', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  describe('listLinks', () => {
    test('calls GET /guides/{id}/links', async () => {
      guidanceApiClient.request.mockResolvedValue({ ok: true, status: statusCodes.HTTP_STATUS_OK, data: guideLinksResponse() })

      await linksApi.listLinks('guide 1')

      expect(guidanceApiClient.request).toHaveBeenCalledWith('/guides/guide%201/links')
    })
  })

  describe('getLink', () => {
    test('calls GET /guides/{id}/links/{linkId}, expecting 404', async () => {
      guidanceApiClient.request.mockResolvedValue({ ok: true, status: statusCodes.HTTP_STATUS_OK, data: linkNowResponse() })

      await linksApi.getLink('guide 1', 'version 1.2')

      expect(guidanceApiClient.request).toHaveBeenCalledWith('/guides/guide%201/links/version%201.2', {
        expected: [statusCodes.HTTP_STATUS_NOT_FOUND]
      })
    })
  })

  describe('chooseGuideForLink', () => {
    test('calls PUT /guides/{id}/links/{linkId}/choice with the guide chosen, expecting 404, 409 and 422', async () => {
      guidanceApiClient.request.mockResolvedValue({ ok: true, status: statusCodes.HTTP_STATUS_OK, data: linkNowResponse() })

      await linksApi.chooseGuideForLink('guide 1', 'version 1.2', 'guide-2')

      expect(guidanceApiClient.request).toHaveBeenCalledWith('/guides/guide%201/links/version%201.2/choice', {
        method: 'PUT',
        body: { guideId: 'guide-2' },
        expected: [statusCodes.HTTP_STATUS_NOT_FOUND, statusCodes.HTTP_STATUS_CONFLICT, statusCodes.HTTP_STATUS_UNPROCESSABLE_ENTITY]
      })
    })
  })

  describe('removeChoiceForLink', () => {
    test('calls DELETE /guides/{id}/links/{linkId}/choice, expecting 404', async () => {
      guidanceApiClient.request.mockResolvedValue({ ok: true, status: statusCodes.HTTP_STATUS_OK, data: linkNowResponse() })

      await linksApi.removeChoiceForLink('guide 1', 'version 1.2')

      expect(guidanceApiClient.request).toHaveBeenCalledWith('/guides/guide%201/links/version%201.2/choice', {
        method: 'DELETE',
        expected: [statusCodes.HTTP_STATUS_NOT_FOUND]
      })
    })
  })
})
