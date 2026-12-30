import nock from 'nock'

import { config } from '../../../../src/config/config.js'
import { guidanceApiClient } from '../../../../src/infra/guidance-api/client.js'
import * as batchApi from '../../../../src/infra/guidance-api/guide-batches.js'
import * as guidanceApiFixtures from '../../../fixtures/guidance-api.js'

const GUIDANCE_API = config.get('guidanceApi.baseUrl')
const BATCHES_PATH = '/guides/staging/batches'

const conversion = {
  fileIds: ['file-1'],
  convertedBy: { id: 'user-1', displayName: 'Ada Admin' }
}

beforeAll(() => {
  nock.disableNetConnect()
})

afterAll(() => {
  nock.enableNetConnect()
})

afterEach(() => {
  nock.cleanAll()
  vi.restoreAllMocks()
})

describe('guide-batches infra', () => {
  test('lists the batches', async () => {
    const batches = guidanceApiFixtures.guideBatchesResponse()
    nock(GUIDANCE_API).get(BATCHES_PATH).reply(200, batches)

    const res = await batchApi.listGuideBatches()

    expect(res.data).toEqual(batches)
  })

  test('fetches a batch', async () => {
    const batch = guidanceApiFixtures.guideBatchResponse()
    nock(GUIDANCE_API).get(`${BATCHES_PATH}/zip-1`).reply(200, batch)

    const res = await batchApi.getGuideBatch('zip-1')

    expect(res.data).toEqual(batch)
  })

  test('escapes the file id in the path', async () => {
    const batch = guidanceApiFixtures.guideBatchResponse()
    nock(GUIDANCE_API).get(`${BATCHES_PATH}/zip%2F1`).reply(200, batch)

    const res = await batchApi.getGuideBatch('zip/1')

    expect(res.data).toEqual(batch)
  })

  test('returns a 404 for an unknown batch', async () => {
    nock(GUIDANCE_API).get(`${BATCHES_PATH}/zip-1`).reply(404)

    const res = await batchApi.getGuideBatch('zip-1')

    expect(res).toMatchObject({ ok: false, status: 404, data: null })
  })

  test('sends the guides to convert', async () => {
    const converting = guidanceApiFixtures.batchConversionResponse()
    nock(GUIDANCE_API)
      .post(`${BATCHES_PATH}/zip-1/conversions`, conversion)
      .reply(202, converting)

    const res = await batchApi.convertGuideBatch('zip-1', conversion)

    expect(res).toMatchObject({ status: 202, data: converting })
  })

  test.each([404, 409])('returns a %i for a conversion', async (status) => {
    nock(GUIDANCE_API).post(`${BATCHES_PATH}/zip-1/conversions`).reply(status)

    const res = await batchApi.convertGuideBatch('zip-1', conversion)

    expect(res).toMatchObject({ ok: false, status, data: null })
  })

  test('allows 10 seconds to start a conversion', async () => {
    const request = vi.spyOn(guidanceApiClient, 'request')
    nock(GUIDANCE_API)
      .post(`${BATCHES_PATH}/zip-1/conversions`)
      .reply(202, guidanceApiFixtures.batchConversionResponse())

    await batchApi.convertGuideBatch('zip-1', conversion)

    expect(request).toHaveBeenCalledWith(
      `${BATCHES_PATH}/zip-1/conversions`,
      expect.objectContaining({ timeout: 10000 })
    )
  })
})
