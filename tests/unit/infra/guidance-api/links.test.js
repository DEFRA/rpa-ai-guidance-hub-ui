import { statusCodes } from '../../../../src/constants/status-codes.js'

import { guidanceApiClient } from '../../../../src/infra/guidance-api/client.js'
import * as linksApi from '../../../../src/infra/guidance-api/links.js'

vi.mock('../../../../src/infra/guidance-api/client.js', () => ({
  guidanceApiClient: { request: vi.fn() }
}))

describe('links infra', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  describe('listLinks', () => {
    test('calls GET /guides/{id}/links', async () => {
      guidanceApiClient.request.mockResolvedValue({ ok: true, status: 200, data: {} })

      await linksApi.listLinks('guide 1')

      expect(guidanceApiClient.request).toHaveBeenCalledWith('/guides/guide%201/links')
    })
  })

  describe('getLink', () => {
    test('calls GET /guides/{id}/links/{linkId}, expecting 404', async () => {
      guidanceApiClient.request.mockResolvedValue({ ok: true, status: 200, data: {} })

      await linksApi.getLink('guide 1', 'version 1.2')

      expect(guidanceApiClient.request).toHaveBeenCalledWith('/guides/guide%201/links/version%201.2', {
        expected: [statusCodes.HTTP_STATUS_NOT_FOUND]
      })
    })
  })
})
