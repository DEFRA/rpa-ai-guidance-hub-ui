import { statusCodes } from '../../../../src/constants/status-codes.js'

import { guidanceApiClient } from '../../../../src/infra/guidance-api/client.js'
import {
  convertGuideBatch,
  getGuideBatch,
  listGuideBatches
} from '../../../../src/infra/guidance-api/guide-batches.js'

vi.mock('../../../../src/infra/guidance-api/client.js', () => ({
  guidanceApiClient: { request: vi.fn() }
}))

describe('guide-batches infra', () => {
  test('lists the batches', async () => {
    await listGuideBatches()

    expect(guidanceApiClient.request).toHaveBeenCalledWith(
      '/guides/staging/batches'
    )
  })

  test('fetches a batch, expecting a 404', async () => {
    await getGuideBatch('zip-1')

    expect(guidanceApiClient.request).toHaveBeenCalledWith(
      '/guides/staging/batches/zip-1',
      {
        expected: [statusCodes.HTTP_STATUS_NOT_FOUND]
      }
    )
  })

  test('starts a conversion, expecting a 404 or 409', async () => {
    const conversion = {
      fileIds: ['file-1'],
      convertedBy: { id: 'user-1', displayName: 'Ada Admin' }
    }

    await convertGuideBatch('zip-1', conversion)

    expect(guidanceApiClient.request).toHaveBeenCalledWith(
      '/guides/staging/batches/zip-1/conversions',
      {
        method: 'POST',
        body: conversion,
        expected: [
          statusCodes.HTTP_STATUS_NOT_FOUND,
          statusCodes.HTTP_STATUS_CONFLICT
        ],
        timeout: 30000
      }
    )
  })

  test('encodes the file id', async () => {
    await getGuideBatch('zip/1 a')

    expect(guidanceApiClient.request).toHaveBeenCalledWith(
      '/guides/staging/batches/zip%2F1%20a',
      expect.anything()
    )
  })
})
