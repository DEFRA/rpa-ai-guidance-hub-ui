import { statusCodes } from '../../../src/constants/status-codes.js'

import * as batchApi from '../../../src/infra/guidance-api/guide-batches.js'
import * as guideBatchesService from '../../../src/services/guide-batches.js'
import * as guidanceApiFixtures from '../../fixtures/guidance-api.js'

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
  batchApi.getGuideBatch.mockResolvedValue(
    ok(guidanceApiFixtures.guideBatchResponse({ guides }))
  )

  return guideBatchesService.getBatch('zip-1')
}

describe('guide-batches service', () => {
  test('lists the batches', async () => {
    batchApi.listGuideBatches.mockResolvedValue(
      ok(guidanceApiFixtures.guideBatchesResponse())
    )

    const batches = await guideBatchesService.listBatches()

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
      batchApi.getGuideBatch.mockResolvedValue(NOT_FOUND)

      expect(await guideBatchesService.getBatch('zip-1')).toBeNull()
    })

    test('returns what stopped a batch', async () => {
      const problems = [
        guidanceApiFixtures.batchProblemResponse(),
        guidanceApiFixtures.batchProblemResponse({
          code: 'invalid_zip',
          file: null,
          field: null
        })
      ]
      batchApi.getGuideBatch.mockResolvedValue(
        ok(
          guidanceApiFixtures.guideBatchResponse({ status: 'failed', problems })
        )
      )

      const batch = await guideBatchesService.getBatch('zip-1')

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
        guidanceApiFixtures.batchGuideResponse({ action: 'update', replaces })
      ])

      expect(batch.guides[0]).toMatchObject({
        action: 'update',
        versionNumber: '2.0',
        replaces
      })
    })

    test('says where a document has pictures to replace', async () => {
      const processing = guidanceApiFixtures.processingResponse({
        status: 'failed',
        error: guidanceApiFixtures.processingErrorResponse({
          code: 'unsupported_content',
          problems: [guidanceApiFixtures.problemResponse()]
        })
      })

      const batch = await batchWith([
        guidanceApiFixtures.batchGuideResponse({ processing })
      ])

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
      const batch = await batchWith([
        guidanceApiFixtures.batchGuideResponse({ processing: null })
      ])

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
      batchApi.convertGuideBatch.mockResolvedValue(
        accepted(guidanceApiFixtures.batchConversionResponse())
      )

      await guideBatchesService.convertGuides('zip-1', {
        fileIds: ['file-1'],
        user
      })

      expect(batchApi.convertGuideBatch).toHaveBeenCalledWith('zip-1', {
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
      const processing = guidanceApiFixtures.processingResponse({
        stage: 'save',
        status: 'pending'
      })
      const batch = guidanceApiFixtures.guideBatchResponse({
        guides: [
          guidanceApiFixtures.batchGuideResponse({ processing }),
          guidanceApiFixtures.batchGuideResponse({ fileId: 'file-2' })
        ]
      })
      batchApi.convertGuideBatch.mockResolvedValue(
        accepted(
          guidanceApiFixtures.batchConversionResponse({ batch, refused })
        )
      )

      const result = await guideBatchesService.convertGuides('zip-1', {
        fileIds: ['file-1', 'file-2'],
        user
      })

      expect(result.code).toBe(guideBatchesService.RESULTS.CONVERSION_STARTED)
      expect(result.refused).toEqual(refused)
      expect(result.batch.guides[0]).toMatchObject({
        parsingStatus: 'complete',
        savingStatus: 'pending'
      })
    })

    test('reports when every guide is refused', async () => {
      const refused = [
        {
          fileId: 'file-1',
          reason: 'expired',
          message: 'File file-1 is not staged'
        }
      ]
      batchApi.convertGuideBatch.mockResolvedValue(
        accepted(guidanceApiFixtures.batchConversionResponse({ refused }))
      )

      const result = await guideBatchesService.convertGuides('zip-1', {
        fileIds: ['file-1'],
        user
      })

      expect(result).toMatchObject({
        code: guideBatchesService.RESULTS.NOTHING_STARTED,
        batch: { fileId: 'zip-1' },
        refused
      })
    })

    test.each([
      [
        'an unknown batch',
        NOT_FOUND,
        guideBatchesService.RESULTS.BATCH_NOT_FOUND
      ],
      [
        'a batch that is not ready',
        CONFLICT,
        guideBatchesService.RESULTS.BATCH_NOT_READY
      ]
    ])('reports %s', async (_case, response, code) => {
      batchApi.convertGuideBatch.mockResolvedValue(response)

      expect(
        await guideBatchesService.convertGuides('zip-1', {
          fileIds: ['file-1'],
          user
        })
      ).toEqual({ code })
    })
  })

  test('counts the documents checked', async () => {
    const batch = await batchWith([
      guidanceApiFixtures.batchGuideResponse({
        processing: guidanceApiFixtures.processingResponse({
          status: 'complete'
        })
      }),
      guidanceApiFixtures.batchGuideResponse({
        processing: guidanceApiFixtures.processingResponse({ status: 'failed' })
      }),
      guidanceApiFixtures.batchGuideResponse({
        processing: guidanceApiFixtures.processingResponse({
          status: 'in_progress'
        })
      }),
      guidanceApiFixtures.batchGuideResponse({ processing: null })
    ])

    expect(guideBatchesService.checkingCountsOf(batch)).toEqual({
      done: 2,
      total: 4
    })
  })

  test('counts the chosen guides converted', async () => {
    const saved = guidanceApiFixtures.processingResponse({
      stage: 'save',
      status: 'complete'
    })
    const batch = await batchWith([
      guidanceApiFixtures.batchGuideResponse({
        fileId: 'live',
        guideId: 'guide-1',
        processing: saved
      }),
      guidanceApiFixtures.batchGuideResponse({
        fileId: 'failed',
        processing: guidanceApiFixtures.processingResponse({
          stage: 'save',
          status: 'failed'
        })
      }),
      guidanceApiFixtures.batchGuideResponse({
        fileId: 'saving',
        processing: guidanceApiFixtures.processingResponse({
          stage: 'save',
          status: 'in_progress'
        })
      }),
      guidanceApiFixtures.batchGuideResponse({
        fileId: 'not-chosen',
        guideId: 'guide-2',
        processing: saved
      })
    ])

    expect(
      guideBatchesService.conversionCountsOf(batch, [
        'live',
        'failed',
        'saving'
      ])
    ).toEqual({
      done: 2,
      total: 3
    })
  })

  test('counts a guide not started as unfinished', async () => {
    const batch = await batchWith([
      guidanceApiFixtures.batchGuideResponse({ fileId: 'not-started' })
    ])

    expect(
      guideBatchesService.conversionCountsOf(batch, ['not-started'])
    ).toEqual({
      done: 0,
      total: 1
    })
  })
})
