import * as stagedDocumentsService from '../../../../../../src/services/staged-documents.js'
import { getConversionProgress } from '../../../../../../src/pages/create-guidance/upload-guide/converting/progress.js'
import { CONVERSION_MESSAGES, FAILURE_MESSAGES } from '../../../../../fixtures/messages.js'

function stagedDocument (fields = {}) {
  return {
    fileId: 'file-1',
    parsingStatus: 'complete',
    documentId: 'document-1',
    savingStatus: 'in_progress',
    saveStepsCompleted: 0,
    saveStepsTotal: null,
    saveError: null,
    saveErrorCode: null,
    saveProblems: [],
    ...fields
  }
}

describe('conversion progress', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  test('shows the save starting before the API knows how many parts there are', async () => {
    vi.spyOn(stagedDocumentsService, 'getStagedDocumentById').mockResolvedValue(stagedDocument())

    const progress = await getConversionProgress('file-1')

    expect(progress).toEqual(expect.objectContaining({
      percentage: 0,
      label: 'Starting to convert the document',
      isComplete: false,
      isError: false
    }))
  })

  test('shows how many of the document\'s parts are saved, as a percentage of them all', async () => {
    vi.spyOn(stagedDocumentsService, 'getStagedDocumentById')
      .mockResolvedValue(stagedDocument({ saveStepsCompleted: 37, saveStepsTotal: 74 }))

    const progress = await getConversionProgress('file-1')

    expect(progress).toEqual(expect.objectContaining({
      percentage: 50,
      label: 'Saving the document: 37 of 74 parts saved',
      isComplete: false,
      isError: false
    }))
  })

  test('is complete when the document is saved', async () => {
    vi.spyOn(stagedDocumentsService, 'getStagedDocumentById')
      .mockResolvedValue(stagedDocument({ savingStatus: 'complete', saveStepsCompleted: 74, saveStepsTotal: 74 }))

    const progress = await getConversionProgress('file-1')

    expect(progress).toEqual(expect.objectContaining({
      percentage: 100,
      label: 'Document converted',
      isComplete: true,
      isError: false
    }))
  })

  test('names the guide the document was saved as, only once it is saved', async () => {
    const getStagedDocument = vi.spyOn(stagedDocumentsService, 'getStagedDocumentById')

    getStagedDocument.mockResolvedValue(stagedDocument({ saveStepsCompleted: 37, saveStepsTotal: 74 }))
    const saving = await getConversionProgress('file-1')

    getStagedDocument.mockResolvedValue(stagedDocument({ savingStatus: 'complete', saveStepsCompleted: 74, saveStepsTotal: 74 }))
    const saved = await getConversionProgress('file-1')

    expect(saving.guideId).toBeNull()
    expect(saved.guideId).toBe('document-1')
  })

  test('tells the user what to do next when the save fails', async () => {
    vi.spyOn(stagedDocumentsService, 'getStagedDocumentById')
      .mockResolvedValue(stagedDocument({ savingStatus: 'failed', saveStepsCompleted: 3, saveStepsTotal: 74, saveError: 'refused' }))

    const progress = await getConversionProgress('file-1')

    expect(progress).toEqual(expect.objectContaining({
      percentage: 4,
      isComplete: false,
      isError: true,
      message: CONVERSION_MESSAGES.failed,
      detail: CONVERSION_MESSAGES.failedDetail
    }))
  })

  test('tells the user to start again when the upload has expired', async () => {
    vi.spyOn(stagedDocumentsService, 'getStagedDocumentById').mockResolvedValue(null)

    const progress = await getConversionProgress('file-1')

    expect(progress).toEqual(expect.objectContaining({
      isError: true,
      message: CONVERSION_MESSAGES.expired,
      detail: CONVERSION_MESSAGES.expiredDetail
    }))
  })

  describe('when the save fails', () => {
    function failedWith (saveErrorCode, fields = {}) {
      vi.spyOn(stagedDocumentsService, 'getStagedDocumentById')
        .mockResolvedValue(stagedDocument({ savingStatus: 'failed', saveErrorCode, ...fields }))

      return getConversionProgress('file-1')
    }

    test.each([
      'not_started',
      'unexpected',
      null,
      'something_new'
    ])('offers to convert again after %s', async (code) => {
      expect(await failedWith(code)).toEqual(expect.objectContaining({
        message: CONVERSION_MESSAGES.failed,
        detail: CONVERSION_MESSAGES.failedDetail,
        problemsUrl: null
      }))
    })

    test.each([
      'source_refused',
      'misfiled_version',
      'overtaken_version',
      'content_missing',
      'index_refused'
    ])('says it cannot be converted after %s', async (code) => {
      expect(await failedWith(code)).toEqual(expect.objectContaining({
        message: CONVERSION_MESSAGES.notConverted,
        detail: CONVERSION_MESSAGES.notConvertedDetail
      }))
    })

    test('says the upload expired after source_missing', async () => {
      expect(await failedWith('source_missing')).toEqual(expect.objectContaining({
        message: CONVERSION_MESSAGES.expired
      }))
    })

    test('says the file is not a Word document', async () => {
      expect(await failedWith('not_a_word_document')).toEqual(expect.objectContaining({
        message: FAILURE_MESSAGES.notWordDocument,
        problemsUrl: null
      }))
    })

    test('links to the problems page for pictures it cannot convert', async () => {
      const progress = await failedWith('unsupported_content', {
        saveProblems: [{
          code: 'unsupported_picture',
          severity: 'error',
          locations: [{ sectionNumber: '1', sectionHeading: 'Intro' }],
          details: { format: 'emf', count: 1 }
        }]
      })

      expect(progress).toEqual(expect.objectContaining({
        message: FAILURE_MESSAGES.unsupported,
        detail: null,
        problemsUrl: '/create-guidance/upload-guide/problems'
      }))
    })
  })
})
