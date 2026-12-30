import { statusCodes } from '../../../src/constants/status-codes.js'

import * as guideBatchesApi
  from '../../../src/infra/guidance-api/guide-batches.js'
import {
  RESULTS,
  checkingCountsOf,
  conversionCountsOf,
  convertGuides,
  getBatch,
  listBatches
} from '../../../src/services/guide-batches.js'
import {
  batchConversionResponse,
  batchGuideResponse,
  batchProblemResponse,
  guideBatchResponse,
  guideBatchesResponse,
  problemResponse,
  processingErrorResponse,
  processingResponse
} from '../../fixtures/guidance-api.js'

vi.mock('../../../src/infra/guidance-api/guide-batches.js')

const NOT_FOUND = {
  ok: false,
  status: statusCodes.HTTP_STATUS_NOT_FOUND,
  data: null
}
const CONFLICT = {
  ok: false,
  status: statusCodes.HTTP_STATUS_CONFLICT,
  data: null
}

function ok (data) {
  return { ok: true, status: statusCodes.HTTP_STATUS_OK, data }
}

function accepted (data) {
  return { ok: true, status: statusCodes.HTTP_STATUS_ACCEPTED, data }
}

async function batchWith (guides) {
  guideBatchesApi.getGuideBatch.mockResolvedValue(
    ok(guideBatchResponse({ guides }))
  )

  return getBatch('zip-1')
}

describe('guide-batches service', () => {
  test('lists the batches', async () => {
    guideBatchesApi.listGuideBatches.mockResolvedValue(
      ok(guideBatchesResponse())
    )

    const batches = await listBatches()

    expect(batches).toEqual([
      expect.objectContaining({
        fileId: 'zip-1',
        guideCount: 8,
        problemCount: 0
      })
    ])
  })

  describe('getBatch', () => {
    test('returns null for an unknown batch', async () => {
      guideBatchesApi.getGuideBatch.mockResolvedValue(NOT_FOUND)

      expect(await getBatch('zip-1')).toBeNull()
    })

    test('returns what stopped a batch', async () => {
      const problems = [
        batchProblemResponse(),
        batchProblemResponse({ code: 'invalid_zip', file: null, field: null })
      ]
      guideBatchesApi.getGuideBatch.mockResolvedValue(
        ok(guideBatchResponse({ status: 'failed', problems }))
      )

      const batch = await getBatch('zip-1')

      expect(batch).toMatchObject({
        fileId: 'zip-1',
        status: 'failed',
        expiresAt: '2026-12-31T09:00:00Z'
      })
      expect(batch.problems).toEqual(problems)
    })

    test('returns the guide a new version replaces', async () => {
      const replaces = {
        guideId: 'guide-1',
        versionId: 'version-1',
        title: 'Assess late claims',
        versionNumber: '1.3'
      }

      const batch = await batchWith([
        batchGuideResponse({ action: 'update', replaces })
      ])

      expect(batch.guides[0]).toMatchObject({
        action: 'update',
        versionNumber: '2.0',
        replaces
      })
    })

    test('says where a document has pictures to replace', async () => {
      const processing = processingResponse({
        status: 'failed',
        error: processingErrorResponse({
          code: 'unsupported_content',
          problems: [problemResponse()]
        })
      })

      const batch = await batchWith([batchGuideResponse({ processing })])

      expect(batch.guides[0]).toMatchObject({
        parsingStatus: 'failed',
        parsingErrorCode: 'unsupported_content',
        parsingProblems: [
          {
            code: 'unsupported_picture',
            locations: [
              {
                sectionNumber: '3.1',
                sectionHeading: 'Who can apply',
                count: 1
              }
            ]
          }
        ]
      })
      expect(batch.guides[0]).not.toHaveProperty('processing')
    })

    test('gives a guide that is not staged no statuses', async () => {
      const batch = await batchWith([batchGuideResponse({ processing: null })])

      expect(batch.guides[0]).toMatchObject({
        parsingStatus: null,
        parsingProblems: [],
        savingStatus: null
      })
    })
  })

  describe('convertGuides', () => {
    const user = {
      id: 'user-1',
      displayName: 'Ada Admin',
      email: 'ada@example.com'
    }

    test('sends only the user id and name', async () => {
      guideBatchesApi.convertGuideBatch.mockResolvedValue(
        accepted(batchConversionResponse())
      )

      await convertGuides('zip-1', { fileIds: ['file-1'], user })

      expect(guideBatchesApi.convertGuideBatch).toHaveBeenCalledWith('zip-1', {
        fileIds: ['file-1'],
        convertedBy: { id: 'user-1', displayName: 'Ada Admin' }
      })
    })

    test('returns the batch and the guides refused', async () => {
      const refused = [
        {
          fileId: 'file-2',
          reason: 'guide_changed',
          message: 'Not the latest version'
        }
      ]
      const processing = processingResponse({
        stage: 'save',
        status: 'pending'
      })
      const batch = guideBatchResponse({
        guides: [batchGuideResponse({ processing })]
      })
      guideBatchesApi.convertGuideBatch.mockResolvedValue(
        accepted(batchConversionResponse({ batch, refused }))
      )

      const result = await convertGuides('zip-1', {
        fileIds: ['file-1', 'file-2'],
        user
      })

      expect(result.code).toBe(RESULTS.CONVERSION_STARTED)
      expect(result.refused).toEqual(refused)
      expect(result.batch.guides[0]).toMatchObject({
        parsingStatus: 'complete',
        savingStatus: 'pending'
      })
    })

    test.each([
      ['an unknown batch', NOT_FOUND, RESULTS.BATCH_NOT_FOUND],
      ['a batch that is not ready', CONFLICT, RESULTS.BATCH_NOT_READY]
    ])('reports %s', async (_case, response, code) => {
      guideBatchesApi.convertGuideBatch.mockResolvedValue(response)

      expect(
        await convertGuides('zip-1', { fileIds: ['file-1'], user })
      ).toEqual({ code })
    })
  })

  test('counts the documents checked', async () => {
    const batch = await batchWith([
      batchGuideResponse({
        processing: processingResponse({ status: 'complete' })
      }),
      batchGuideResponse({
        processing: processingResponse({ status: 'failed' })
      }),
      batchGuideResponse({
        processing: processingResponse({ status: 'in_progress' })
      }),
      batchGuideResponse({ processing: null })
    ])

    expect(checkingCountsOf(batch)).toEqual({ done: 2, total: 4 })
  })

  test('counts the chosen guides converted', async () => {
    const batch = await batchWith([
      batchGuideResponse({ fileId: 'live', guideId: 'guide-1' }),
      batchGuideResponse({
        fileId: 'failed',
        processing: processingResponse({ stage: 'save', status: 'failed' })
      }),
      batchGuideResponse({
        fileId: 'saving',
        processing: processingResponse({ stage: 'save', status: 'in_progress' })
      }),
      batchGuideResponse({ fileId: 'not-chosen', guideId: 'guide-2' })
    ])

    expect(conversionCountsOf(batch, ['live', 'failed', 'saving'])).toEqual({
      done: 2,
      total: 3
    })
  })

  test('does not count a refused guide as converted', async () => {
    const batch = await batchWith([batchGuideResponse({ fileId: 'refused' })])

    expect(conversionCountsOf(batch, ['refused'])).toEqual({
      done: 0,
      total: 1
    })
  })
})
