vi.mock('../../../../src/services/uploader.js', () => ({
  getUploadStatus: vi.fn(),
  initiateUpload: vi.fn()
}))

vi.mock('../../../../src/services/staged-documents.js', () => ({
  getStagedDocumentById: vi.fn()
}))

vi.mock('../../../../src/pages/create-guidance/session.js', () => ({
  getGuideUpload: vi.fn(),
  setGuideUploadCompletedSteps: vi.fn(),
  setGuideUploadFileId: vi.fn(),
  setGuideUploadStaged: vi.fn()
}))

import { getUploadStatus, initiateUpload } from '../../../../src/services/uploader.js'
import { getStagedDocumentById } from '../../../../src/services/staged-documents.js'
import { getGuideUpload, setGuideUploadCompletedSteps, setGuideUploadFileId, setGuideUploadStaged } from '../../../../src/pages/create-guidance/session.js'
import {
  getUploadOutcome,
  getGuideUploadProgress,
  RESULTS,
  startMigration
} from '../../../../src/pages/create-guidance/service.js'
import { FAILURE_MESSAGES, UPLOAD_STEP_MESSAGES } from '../../../fixtures/messages.js'

const initiated = { uploadStatus: 'initiated', isReady: false, files: [], hasRejectedFiles: false }
const pending = { uploadStatus: 'pending', isReady: false, files: [{ fileStatus: 'pending' }], hasRejectedFiles: false }
const complete = { uploadStatus: 'ready', isReady: true, files: [{ fileId: 'file-1', fileStatus: 'complete' }], hasRejectedFiles: false }
const noFile = { uploadStatus: 'ready', isReady: true, files: [], hasRejectedFiles: false }
const rejected = {
  uploadStatus: 'ready',
  isReady: true,
  hasRejectedFiles: true,
  files: [{ fileStatus: 'rejected', error: { code: 'FILE_VIRUS', message: 'The selected file contains a virus' } }]
}

describe('create-guidance service', () => {
  let request

  beforeEach(() => {
    request = {}
    vi.clearAllMocks()
  })

  describe('startMigration', () => {
    test('initiates a new upload and returns MIGRATION_STARTED with the new id when none exists', async () => {
      const upload = { hasUpload: () => false }
      initiateUpload.mockResolvedValue({ uploadId: 'new-upload-id' })

      const result = await startMigration(upload)

      expect(result).toEqual({ code: RESULTS.MIGRATION_STARTED, uploadId: 'new-upload-id' })
      expect(getUploadStatus).not.toHaveBeenCalled()
    })

    test('returns UPLOAD_AVAILABLE when the existing upload is still initiated', async () => {
      const upload = { hasUpload: () => true, activeUploadId: 'u-1' }
      getUploadStatus.mockResolvedValue(initiated)

      const result = await startMigration(upload)

      expect(result).toEqual({ code: RESULTS.UPLOAD_AVAILABLE })
      expect(getUploadStatus).toHaveBeenCalledWith('u-1')
      expect(initiateUpload).not.toHaveBeenCalled()
    })

    test('returns UPLOAD_PENDING while the existing upload is being scanned', async () => {
      const upload = { hasUpload: () => true, activeUploadId: 'u-1' }
      getUploadStatus.mockResolvedValue(pending)

      const result = await startMigration(upload)

      expect(result).toEqual({ code: RESULTS.UPLOAD_PENDING })
    })

    test('returns UPLOAD_COMPLETE when the existing upload scanned clean', async () => {
      const upload = { hasUpload: () => true, activeUploadId: 'u-1', wasStaged: false }
      getUploadStatus.mockResolvedValue(complete)
      getStagedDocumentById.mockResolvedValue(null)

      const result = await startMigration(upload)

      expect(result).toEqual({ code: RESULTS.UPLOAD_COMPLETE })
    })

    test('returns UPLOAD_COMPLETE while the scanned-clean file is still being validated', async () => {
      const upload = { hasUpload: () => true, activeUploadId: 'u-1' }
      getUploadStatus.mockResolvedValue(complete)
      getStagedDocumentById.mockResolvedValue({ fileId: 'file-1', parsingStatus: 'in_progress', parsingError: null, parsingErrorCode: null, parsingProblems: [] })

      const result = await startMigration(upload)

      expect(result).toEqual({ code: RESULTS.UPLOAD_COMPLETE })
    })

    test('initiates a fresh upload when the scanned-clean file failed validation', async () => {
      const upload = { hasUpload: () => true, activeUploadId: 'u-1' }
      getUploadStatus.mockResolvedValue(complete)
      getStagedDocumentById.mockResolvedValue({ fileId: 'file-1', parsingStatus: 'failed', parsingError: 'boom', parsingErrorCode: null, parsingProblems: [] })
      initiateUpload.mockResolvedValue({ uploadId: 'u-2' })

      const result = await startMigration(upload)

      expect(result).toEqual({ code: RESULTS.MIGRATION_STARTED, uploadId: 'u-2' })
    })

    test.each([
      'unsupported_content',
      'overtaken_version'
    ])('initiates a fresh upload when the save failed with %s', async (saveErrorCode) => {
      const upload = { hasUpload: () => true, activeUploadId: 'u-1' }
      getUploadStatus.mockResolvedValue(complete)
      getStagedDocumentById.mockResolvedValue({ parsingStatus: 'complete', savingStatus: 'failed', saveErrorCode })
      initiateUpload.mockResolvedValue({ uploadId: 'u-2' })

      const result = await startMigration(upload)

      expect(result).toEqual({ code: RESULTS.MIGRATION_STARTED, uploadId: 'u-2' })
    })

    test('keeps the upload when its save can be tried again', async () => {
      const upload = { hasUpload: () => true, activeUploadId: 'u-1' }
      getUploadStatus.mockResolvedValue(complete)
      getStagedDocumentById.mockResolvedValue({ parsingStatus: 'complete', savingStatus: 'failed', saveErrorCode: 'unexpected' })

      const result = await startMigration(upload)

      expect(result).toEqual({ code: RESULTS.UPLOAD_COMPLETE })
      expect(initiateUpload).not.toHaveBeenCalled()
    })

    test('initiates a fresh upload when a staged file has expired', async () => {
      const upload = { hasUpload: () => true, activeUploadId: 'u-1', fileId: 'file-1', wasStaged: true }
      getStagedDocumentById.mockResolvedValue(null)
      initiateUpload.mockResolvedValue({ uploadId: 'u-2' })

      const result = await startMigration(upload)

      expect(result).toEqual({ code: RESULTS.MIGRATION_STARTED, uploadId: 'u-2' })
    })

    test('asks only the guidance API about a staged file', async () => {
      const upload = { hasUpload: () => true, activeUploadId: 'u-1', fileId: 'file-1', wasStaged: true }
      getStagedDocumentById.mockResolvedValue({ fileId: 'file-1', parsingStatus: 'in_progress' })

      const result = await startMigration(upload)

      expect(result).toEqual({ code: RESULTS.UPLOAD_COMPLETE })
      expect(getStagedDocumentById).toHaveBeenCalledWith('file-1')
      expect(getUploadStatus).not.toHaveBeenCalled()
      expect(initiateUpload).not.toHaveBeenCalled()
    })

    test('preserves the existing upload when the guidance API lookup errors transiently', async () => {
      const upload = { hasUpload: () => true, activeUploadId: 'u-1' }
      getUploadStatus.mockResolvedValue(complete)
      getStagedDocumentById.mockRejectedValue(new Error('guidance API unavailable'))

      const result = await startMigration(upload)

      expect(result).toEqual({ code: RESULTS.UPLOAD_COMPLETE })
      expect(initiateUpload).not.toHaveBeenCalled()
    })

    test.each([
      ['was rejected', rejected, 'uploader:rejected'],
      ['had no file', noFile, 'uploader:no-file'],
      ['is no longer known to cdp-uploader', null, 'uploader:missing']
    ])('initiates a fresh upload, and says how the last one failed, when the existing one %s', async (_label, status, failedStatusId) => {
      const upload = { hasUpload: () => true, activeUploadId: 'u-1' }
      getUploadStatus.mockResolvedValue(status)
      initiateUpload.mockResolvedValue({ uploadId: 'u-2' })

      const result = await startMigration(upload)

      expect(result).toEqual({ code: RESULTS.MIGRATION_STARTED, uploadId: 'u-2', failedStatusId })
    })

    test('passes the redirect, destination bucket, and callback to cdp-uploader', async () => {
      initiateUpload.mockResolvedValue({ uploadId: 'u-1' })

      await startMigration({ hasUpload: () => false })

      expect(initiateUpload).toHaveBeenCalledWith(expect.objectContaining({
        redirect: '/create-guidance/upload-guide/processing',
        s3Bucket: 'rpa-ai-guidance-hub-source-docs',
        callback: expect.stringContaining('/guides/staging/callback')
      }))
    })

    test('restricts cdp-uploader to the .docx MIME type only', async () => {
      initiateUpload.mockResolvedValue({ uploadId: 'u-1' })

      await startMigration({ hasUpload: () => false })

      expect(initiateUpload.mock.calls[0][0].mimeTypes).toEqual([
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ])
    })

    test('restricts a replacement upload to .docx files when the earlier file failed validation', async () => {
      getUploadStatus.mockResolvedValue(complete)
      getStagedDocumentById.mockResolvedValue({ fileId: 'file-1', parsingStatus: 'failed', parsingError: 'boom', parsingErrorCode: null, parsingProblems: [] })
      initiateUpload.mockResolvedValue({ uploadId: 'u-2' })

      await startMigration({ hasUpload: () => true, activeUploadId: 'u-1' })

      expect(initiateUpload).toHaveBeenCalledWith(expect.objectContaining({
        mimeTypes: [
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        ]
      }))
    })
  })

  describe('getUploadOutcome', () => {
    test('returns NO_UPLOAD when the session has no upload', async () => {
      getGuideUpload.mockReturnValue(null)

      expect(await getUploadOutcome(request)).toEqual({ code: RESULTS.NO_UPLOAD })
      expect(getUploadStatus).not.toHaveBeenCalled()
    })

    test.each([
      ['initiated', initiated, RESULTS.UPLOAD_AVAILABLE],
      ['pending', pending, RESULTS.UPLOAD_PENDING],
      ['ready with a clean file', complete, RESULTS.UPLOAD_COMPLETE]
    ])('classifies a %s upload', async (_label, status, code) => {
      getGuideUpload.mockReturnValue({ activeUploadId: 'u-1', hasUpload: () => true })
      getUploadStatus.mockResolvedValue(status)

      const outcome = await getUploadOutcome(request)

      expect(outcome.code).toBe(code)
      expect(outcome.failure).toBeUndefined()
      expect(outcome.status).toBe(status)
    })

    test('reports a rejected file as failed with cdp-uploader\'s message', async () => {
      getGuideUpload.mockReturnValue({ activeUploadId: 'u-1', hasUpload: () => true })
      getUploadStatus.mockResolvedValue(rejected)

      const outcome = await getUploadOutcome(request)

      expect(outcome.code).toBe(RESULTS.UPLOAD_FAILED)
      expect(outcome.failure).toEqual({
        statusId: 'uploader:rejected',
        message: 'The selected file contains a virus'
      })
    })

    test('reports a ready upload with no file as failed rather than complete', async () => {
      getGuideUpload.mockReturnValue({ activeUploadId: 'u-1', hasUpload: () => true })
      getUploadStatus.mockResolvedValue(noFile)

      const outcome = await getUploadOutcome(request)

      expect(outcome.code).toBe(RESULTS.UPLOAD_FAILED)
      expect(outcome.failure.statusId).toBe('uploader:no-file')
    })

    test('reports an upload cdp-uploader no longer knows as failed', async () => {
      getGuideUpload.mockReturnValue({ activeUploadId: 'u-1', hasUpload: () => true })
      getUploadStatus.mockResolvedValue(null)

      const outcome = await getUploadOutcome(request)

      expect(outcome.code).toBe(RESULTS.UPLOAD_FAILED)
      expect(outcome.failure.statusId).toBe('uploader:missing')
    })
  })

  describe('getGuideUploadProgress', () => {
    beforeEach(() => {
      getGuideUpload.mockReturnValue({ activeUploadId: 'u-1', hasUpload: () => true, completedStepIds: [] })
    })

    test('reports scanning in progress', async () => {
      getUploadStatus.mockResolvedValue(pending)

      const progress = await getGuideUploadProgress(request)

      expect(progress).toEqual({
        statusId: 'uploader:pending',
        label: 'Scanning for viruses',
        percentage: 50,
        isComplete: false,
        isError: false,
        message: null,
        detail: null
      })
      expect(getUploadStatus).toHaveBeenCalledWith('u-1')
    })

    test('does not check parsing in the same poll that scanning completes, so each stage gets its own poll', async () => {
      getUploadStatus.mockResolvedValue(complete)

      const progress = await getGuideUploadProgress(request)

      expect(progress.isComplete).toBe(false)
      expect(progress.statusId).toBe('parse:in-progress')
      expect(getStagedDocumentById).not.toHaveBeenCalled()
    })

    describe('once scanning has completed', () => {
      beforeEach(() => {
        getGuideUpload.mockReturnValue({ activeUploadId: 'u-1', fileId: 'file-1', hasUpload: () => true, completedStepIds: ['scanning'] })
      })

      test('reports completion once parsing is complete', async () => {
        getStagedDocumentById.mockResolvedValue({ fileId: 'file-1', parsingStatus: 'complete', parsingError: null, parsingErrorCode: null, parsingProblems: [] })

        const progress = await getGuideUploadProgress(request)

        expect(progress.statusId).toBe('uploader:complete')
        expect(progress.isComplete).toBe(true)
        expect(progress.percentage).toBe(100)
        expect(getStagedDocumentById).toHaveBeenCalledWith('file-1')
      })

      test('does not report complete while parsing is still pending', async () => {
        getStagedDocumentById.mockResolvedValue({ fileId: 'file-1', parsingStatus: 'pending', parsingError: null, parsingErrorCode: null, parsingProblems: [] })

        const progress = await getGuideUploadProgress(request)

        expect(progress.isComplete).toBe(false)
        expect(progress.statusId).toBe('parse:in-progress')
      })

      test('does not report complete while parsing is in_progress', async () => {
        getStagedDocumentById.mockResolvedValue({ fileId: 'file-1', parsingStatus: 'in_progress', parsingError: null, parsingErrorCode: null, parsingProblems: [] })

        const progress = await getGuideUploadProgress(request)

        expect(progress.isComplete).toBe(false)
        expect(progress.statusId).toBe('parse:in-progress')
      })

      test('reports an error once parsing fails', async () => {
        getStagedDocumentById.mockResolvedValue({ fileId: 'file-1', parsingStatus: 'failed', parsingError: 'boom', parsingErrorCode: null, parsingProblems: [] })

        const progress = await getGuideUploadProgress(request)

        expect(progress.isComplete).toBe(false)
        expect(progress.isError).toBe(true)
        expect(progress.statusId).toBe('parse:failed')
        expect(progress.message).toBe(UPLOAD_STEP_MESSAGES.cannotOpen)
        expect(progress.detail).toBe(UPLOAD_STEP_MESSAGES.cannotOpenDetail)
      })

      test('says why parsing failed, by its code', async () => {
        getStagedDocumentById.mockResolvedValue({ fileId: 'file-1', parsingStatus: 'failed', parsingError: 'boom', parsingErrorCode: 'not_a_word_document', parsingProblems: [] })

        const progress = await getGuideUploadProgress(request)

        expect(progress.statusId).toBe('parse:failed')
        expect(progress.message).toBe(FAILURE_MESSAGES.notWordDocument)
        expect(progress.detail).toBe(FAILURE_MESSAGES.notWordDocumentDetail)
      })

      test('reports pictures it cannot convert as unsupported', async () => {
        getStagedDocumentById.mockResolvedValue({
          fileId: 'file-1',
          parsingStatus: 'failed',
          parsingError: 'boom',
          parsingErrorCode: 'unsupported_content',
          parsingProblems: [{ code: 'unsupported_picture', severity: 'error', locations: [], details: { format: 'emf', count: 1 } }]
        })

        const progress = await getGuideUploadProgress(request)

        expect(progress.isError).toBe(true)
        expect(progress.statusId).toBe('parse:unsupported')
      })

      test('keeps unsupported content no card describes on the processing page', async () => {
        getStagedDocumentById.mockResolvedValue({ fileId: 'file-1', parsingStatus: 'failed', parsingError: 'boom', parsingErrorCode: 'unsupported_content', parsingProblems: [] })

        const progress = await getGuideUploadProgress(request)

        expect(progress.statusId).toBe('parse:failed')
        expect(progress.message).toBe(FAILURE_MESSAGES.unsupported)
      })

      test('does not report complete or error while no staged document has been claimed yet (404)', async () => {
        getStagedDocumentById.mockResolvedValue(null)

        const progress = await getGuideUploadProgress(request)

        expect(progress.isComplete).toBe(false)
        expect(progress.isError).toBe(false)
        expect(setGuideUploadStaged).not.toHaveBeenCalled()
      })

      test.each(['in_progress', 'failed', 'complete'])('records a file whose parse is %s as staged', async (parsingStatus) => {
        getStagedDocumentById.mockResolvedValue({ fileId: 'file-1', parsingStatus, parsingErrorCode: null, parsingProblems: [] })

        await getGuideUploadProgress(request)

        expect(setGuideUploadStaged).toHaveBeenCalledWith(request)
      })

      test('reports a staged file that has expired', async () => {
        getGuideUpload.mockReturnValue({ activeUploadId: 'u-1', fileId: 'file-1', hasUpload: () => true, completedStepIds: ['scanning'], wasStaged: true })
        getStagedDocumentById.mockResolvedValue(null)

        const progress = await getGuideUploadProgress(request)

        expect(progress.isError).toBe(true)
        expect(progress.message).toBe(UPLOAD_STEP_MESSAGES.notFound)
      })
    })

    test('reports a rejected file with cdp-uploader\'s message', async () => {
      getUploadStatus.mockResolvedValue(rejected)

      const progress = await getGuideUploadProgress(request)

      expect(progress.statusId).toBe('uploader:rejected')
      expect(progress.isError).toBe(true)
      expect(progress.label).toBe('File rejected')
      expect(progress.message).toBe('The selected file contains a virus')
    })

    test('falls back to the step\'s own message when the failure has none', async () => {
      getUploadStatus.mockResolvedValue(noFile)

      const progress = await getGuideUploadProgress(request)

      expect(progress.statusId).toBe('uploader:no-file')
      expect(progress.message).toBe(UPLOAD_STEP_MESSAGES.noFile)
    })

    test('reports a generic failure when cdp-uploader cannot be reached', async () => {
      getUploadStatus.mockRejectedValue(new Error('boom'))

      const progress = await getGuideUploadProgress(request)

      expect(progress.statusId).toBe('uploader:failed')
      expect(progress.isError).toBe(true)
      expect(progress.message).toBe(UPLOAD_STEP_MESSAGES.notChecked)
    })

    test('uses an already-fetched status instead of calling cdp-uploader again', async () => {
      const progress = await getGuideUploadProgress(request, { status: complete })

      expect(progress.isComplete).toBe(false)
      expect(progress.statusId).toBe('parse:in-progress')
      expect(getUploadStatus).not.toHaveBeenCalled()
    })

    test('persists newly completed steps to session', async () => {
      getUploadStatus.mockResolvedValue(complete)

      await getGuideUploadProgress(request)

      expect(setGuideUploadCompletedSteps).toHaveBeenCalledWith(request, ['scanning'])
    })

    test('does not persist or re-check steps already completed in session', async () => {
      getGuideUpload.mockReturnValue({ activeUploadId: 'u-1', fileId: 'file-1', hasUpload: () => true, completedStepIds: ['scanning', 'parse'] })
      getStagedDocumentById.mockResolvedValue({ fileId: 'file-1', parsingStatus: 'complete', parsingError: null, parsingErrorCode: null, parsingProblems: [] })

      const progress = await getGuideUploadProgress(request)

      expect(progress.isComplete).toBe(true)
      expect(getUploadStatus).not.toHaveBeenCalled()
      expect(setGuideUploadCompletedSteps).not.toHaveBeenCalled()
    })

    test('does not persist anything while a step is still pending', async () => {
      getUploadStatus.mockResolvedValue(pending)

      await getGuideUploadProgress(request)

      expect(setGuideUploadCompletedSteps).not.toHaveBeenCalled()
    })

    test('persists newly-discovered fileId to session', async () => {
      getUploadStatus.mockResolvedValue(complete)
      getStagedDocumentById.mockResolvedValue({ fileId: 'file-1', parsingStatus: 'complete', parsingError: null, parsingErrorCode: null, parsingProblems: [] })

      await getGuideUploadProgress(request)

      expect(setGuideUploadFileId).toHaveBeenCalledWith(request, 'file-1')
    })
  })
})
