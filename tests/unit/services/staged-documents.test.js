import { statusCodes } from '../../../src/constants/status-codes.js'

import * as stagedDocumentsApi from '../../../src/infra/guidance-api/staged-documents.js'
import * as stagedDocumentsService from '../../../src/services/staged-documents.js'
import {
  problemResponse,
  processingErrorResponse,
  processingResponse,
  stagedDocumentResponse
} from '../../fixtures/guidance-api.js'

vi.mock('../../../src/infra/guidance-api/staged-documents.js')

describe('staged-documents service', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  function respondWith (data) {
    stagedDocumentsApi.getStagedDocument.mockResolvedValue({
      ok: true,
      status: statusCodes.HTTP_STATUS_OK,
      data
    })
  }

  test('returns a parsed document', async () => {
    respondWith(stagedDocumentResponse({
      processing: processingResponse({ status: 'complete' }),
      title: 'Guide Title',
      version: '1.0',
      lastModified: '2026-05-10T12:00:00.000Z',
      documentIdLink: 'https://example.sharepoint.com/_layouts/15/DocIdRedir.aspx?ID=A-1'
    }))

    const result = await stagedDocumentsService.getStagedDocumentById('file-1')

    expect(result).toEqual({
      fileId: 'file-1',
      title: 'Guide Title',
      version: '1.0',
      lastModified: '2026-05-10T12:00:00.000Z',
      documentIdLink: 'https://example.sharepoint.com/_layouts/15/DocIdRedir.aspx?ID=A-1',
      documentId: null,
      promotedAt: null,
      parsingStatus: 'complete',
      parsingError: null,
      parsingErrorCode: null,
      parsingProblems: [],
      savingStatus: null,
      saveStepsCompleted: null,
      saveStepsTotal: null,
      saveError: null,
      saveErrorCode: null,
      saveProblems: []
    })
  })

  test('fills null defaults', async () => {
    respondWith({ fileId: 'file-1', processing: { stage: 'parse', status: 'pending' } })

    const result = await stagedDocumentsService.getStagedDocumentById('file-1')

    expect(result).toEqual(expect.objectContaining({
      parsingStatus: 'pending',
      title: null,
      version: null,
      lastModified: null,
      documentIdLink: null,
      documentId: null,
      promotedAt: null,
      parsingErrorCode: null,
      parsingProblems: [],
      savingStatus: null,
      saveStepsCompleted: null,
      saveStepsTotal: null
    }))
  })

  test('returns a failed parse', async () => {
    respondWith(stagedDocumentResponse({
      processing: processingResponse({
        status: 'failed',
        error: processingErrorResponse({
          code: 'unsupported_content',
          message: 'Pictures not supported',
          problems: [problemResponse()]
        })
      })
    }))

    const result = await stagedDocumentsService.getStagedDocumentById('file-1')

    expect(result).toEqual(expect.objectContaining({
      parsingStatus: 'failed',
      parsingError: 'Pictures not supported',
      parsingErrorCode: 'unsupported_content',
      parsingProblems: [{
        code: 'unsupported_picture',
        severity: 'error',
        locations: [{ sectionNumber: '3.1', sectionHeading: 'Who can apply', count: 1 }],
        details: { format: 'emf', count: 1 }
      }],
      savingStatus: null,
      saveErrorCode: null,
      saveProblems: []
    }))
  })

  test('returns a parse complete once saving', async () => {
    respondWith(stagedDocumentResponse({
      processing: processingResponse({ stage: 'save', status: 'pending' })
    }))

    const result = await stagedDocumentsService.getStagedDocumentById('file-1')

    expect(result).toEqual(expect.objectContaining({
      parsingStatus: 'complete',
      savingStatus: 'pending'
    }))
  })

  test('returns how far a save has got', async () => {
    respondWith(stagedDocumentResponse({
      processing: processingResponse({
        stage: 'save',
        status: 'failed',
        steps: { completed: 12, total: 74 },
        error: processingErrorResponse({
          code: 'source_refused',
          message: 'The document store refused a write'
        })
      })
    }))

    const result = await stagedDocumentsService.getStagedDocumentById('file-1')

    expect(result).toEqual(expect.objectContaining({
      parsingStatus: 'complete',
      parsingErrorCode: null,
      savingStatus: 'failed',
      saveStepsCompleted: 12,
      saveStepsTotal: 74,
      saveError: 'The document store refused a write',
      saveErrorCode: 'source_refused'
    }))
  })

  test('returns the converted document', async () => {
    respondWith(stagedDocumentResponse({
      processing: processingResponse({ stage: 'save', status: 'complete' }),
      documentId: 'document-1',
      promotedAt: '2026-10-06T11:00:00Z'
    }))

    const result = await stagedDocumentsService.getStagedDocumentById('file-1')

    expect(result).toEqual(expect.objectContaining({
      documentId: 'document-1',
      promotedAt: '2026-10-06T11:00:00Z'
    }))
  })

  test('returns null when document is not found (404)', async () => {
    stagedDocumentsApi.getStagedDocument.mockResolvedValue({
      ok: false,
      status: statusCodes.HTTP_STATUS_NOT_FOUND,
      data: null
    })

    const result = await stagedDocumentsService.getStagedDocumentById('missing-file')

    expect(result).toBeNull()
  })

  test('propagates rejection when infra call fails', async () => {
    const error = new Error('Network error')
    stagedDocumentsApi.getStagedDocument.mockRejectedValue(error)

    await expect(stagedDocumentsService.getStagedDocumentById('file-1')).rejects.toThrow('Network error')
  })
})
