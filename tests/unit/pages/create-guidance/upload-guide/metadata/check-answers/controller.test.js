import { statusCodes } from '../../../../../../../src/constants/status-codes.js'
import * as session from '../../../../../../../src/pages/create-guidance/session.js'
import * as guidesService from '../../../../../../../src/services/guides.js'
import * as referenceDataService from '../../../../../../../src/services/reference-data.js'
import * as stagedDocumentsService from '../../../../../../../src/services/staged-documents.js'
import {
  convertDocument,
  getCheckAnswers
} from '../../../../../../../src/pages/create-guidance/upload-guide/metadata/check-answers/controller.js'
import { METADATA_MESSAGES, REFUSAL_MESSAGES } from '../../../../../../fixtures/messages.js'

vi.mock('../../../../../../../src/services/guides.js')
vi.mock('../../../../../../../src/services/reference-data.js')
vi.mock('../../../../../../../src/pages/create-guidance/session.js')
vi.mock('../../../../../../../src/services/staged-documents.js')

const CHECK_ANSWERS_VIEW = 'create-guidance/upload-guide/metadata/check-answers/page.njk'

function validMetadata (overrides = {}) {
  return {
    guideTitle: 'A title',
    versionNumber: '1.0',
    schemes: ['Sustainable Farming Incentive'],
    owner: 'owner@example.com',
    goal: 'A purpose',
    requirements: 'Training',
    systems: ['CRM'],
    audience: ['Processor'],
    ...overrides
  }
}

function mockUpload (metadata, fileId = 'file-1') {
  const upload = {
    hasUpload: vi.fn(() => true),
    activeUploadId: 'test-upload-id',
    fileId,
    metadata
  }
  session.getGuideUpload.mockReturnValue(upload)
  return upload
}

function mockReferenceData () {
  referenceDataService.getSchemes.mockResolvedValue([{ label: 'Sustainable Farming Incentive', shortLabel: 'Sustainable Farming Incentive' }])
  referenceDataService.getSystems.mockResolvedValue([{ label: 'CRM', shortLabel: 'CRM' }])
  referenceDataService.getAudiences.mockResolvedValue([{ label: 'Processor', shortLabel: 'Processor' }])
}

const UPLOAD_GUIDE_URL = '/create-guidance/upload-guide'

describe('upload-guide metadata check-answers controller', () => {
  let request, h, code

  beforeEach(() => {
    vi.resetAllMocks()
    code = vi.fn()
    h = {
      view: vi.fn(() => ({ code })),
      redirect: vi.fn()
    }
    request = {
      yar: { get: vi.fn(() => null), clear: vi.fn(), flash: vi.fn() },
      logger: { error: vi.fn() }
    }
  })

  describe('getCheckAnswers', () => {
    test('redirects to the upload form if there is no active upload', async () => {
      await getCheckAnswers(request, h)

      expect(h.redirect).toHaveBeenCalledWith('/create-guidance/upload-guide')
    })

    test('asks for the guide again if the version replaced is not known', async () => {
      session.getGuideUpload.mockReturnValue({ hasUpload: () => true, updatesGuideId: 'guide-1', replacesVersionId: null })

      await getCheckAnswers(request, h)

      expect(h.redirect).toHaveBeenCalledWith('/create-guidance/upload-guide/new-or-update')
    })

    test('redirects to the guide details form if its title or schemes are missing', async () => {
      mockUpload({ guideTitle: '' })
      mockReferenceData()

      await getCheckAnswers(request, h)

      expect(h.redirect).toHaveBeenCalledWith('/create-guidance/upload-guide/metadata')
    })

    test('redirects to the purpose form if its answers are missing', async () => {
      mockUpload({ guideTitle: 'A title', versionNumber: '1.0', schemes: ['Sustainable Farming Incentive'] })
      mockReferenceData()

      await getCheckAnswers(request, h)

      expect(h.redirect).toHaveBeenCalledWith('/create-guidance/upload-guide/metadata/purpose')
    })

    test('renders the summary cards with labelled answers and staged doc info', async () => {
      mockUpload(validMetadata(), 'file-1')
      mockReferenceData()
      stagedDocumentsService.getStagedDocumentById.mockResolvedValue({
        version: '1.0',
        lastModified: '2026-06-29T10:00:00.000Z'
      })

      await getCheckAnswers(request, h)

      expect(h.view).toHaveBeenCalledWith(CHECK_ANSWERS_VIEW, expect.objectContaining({
        guideDetailsCard: expect.objectContaining({
          title: { text: "The guide's details" }
        }),
        ownerPurposeCard: expect.objectContaining({
          title: { text: 'Owner and purpose' }
        })
      }))
      expect(code).toHaveBeenCalledWith(statusCodes.HTTP_STATUS_OK)
    })
  })

  describe('convertDocument', () => {
    test('redirects to upload if there is no active upload', async () => {
      await convertDocument(request, h)

      expect(h.redirect).toHaveBeenCalledWith('/create-guidance/upload-guide')
    })

    test('re-renders check answers with an error summary when the guide details answers are missing', async () => {
      mockUpload({ guideTitle: '' })
      mockReferenceData()
      stagedDocumentsService.getStagedDocumentById.mockResolvedValue(null)

      await convertDocument(request, h)

      expect(h.view).toHaveBeenCalledWith(CHECK_ANSWERS_VIEW, expect.objectContaining({
        errorList: expect.arrayContaining([
          expect.objectContaining({ href: '/create-guidance/upload-guide/metadata?from=check' })
        ])
      }))
      expect(code).toHaveBeenCalledWith(statusCodes.HTTP_STATUS_BAD_REQUEST)
    })

    test('links a missing version number back to the guide details, as an upload begun before it was asked for has none', async () => {
      mockUpload(validMetadata({ versionNumber: undefined }))
      mockReferenceData()
      stagedDocumentsService.getStagedDocumentById.mockResolvedValue(null)

      await convertDocument(request, h)

      expect(h.view).toHaveBeenCalledWith(CHECK_ANSWERS_VIEW, expect.objectContaining({
        errorList: [{ text: METADATA_MESSAGES.versionNumberRequired, href: '/create-guidance/upload-guide/metadata?from=check' }]
      }))
      expect(code).toHaveBeenCalledWith(statusCodes.HTTP_STATUS_BAD_REQUEST)
    })

    test('re-renders check answers with an error summary when the purpose answers are missing', async () => {
      mockUpload({ guideTitle: 'A title', versionNumber: '1.0', schemes: ['Sustainable Farming Incentive'] })
      mockReferenceData()
      stagedDocumentsService.getStagedDocumentById.mockResolvedValue(null)

      await convertDocument(request, h)

      expect(h.view).toHaveBeenCalledWith(CHECK_ANSWERS_VIEW, expect.objectContaining({
        errorList: expect.arrayContaining([
          expect.objectContaining({ href: '/create-guidance/upload-guide/metadata/purpose?from=check' })
        ])
      }))
      expect(code).toHaveBeenCalledWith(statusCodes.HTTP_STATUS_BAD_REQUEST)
    })

    test('creates the guide from the upload, its answers and the signed-in user, then confirms it', async () => {
      mockUpload(validMetadata())
      mockReferenceData()
      guidesService.createGuide
        .mockResolvedValue({ code: guidesService.RESULTS.GUIDE_CREATED })
      request.auth = { credentials: { profile: { id: 'user-1', displayName: 'A User' } } }

      await convertDocument(request, h)

      expect(guidesService.createGuide).toHaveBeenCalledWith({
        uploadId: 'test-upload-id',
        fileId: 'file-1',
        metadata: validMetadata(),
        user: { id: 'user-1', displayName: 'A User' }
      })
      expect(h.redirect).toHaveBeenCalledWith('/create-guidance/upload-guide/converted')
    })

    test('follows the save on the converting page when the API saves in the background', async () => {
      mockUpload(validMetadata())
      mockReferenceData()
      vi.spyOn(guidesService, 'createGuide')
        .mockResolvedValue({ code: guidesService.RESULTS.SAVE_STARTED })
      const clearSpy = vi.spyOn(session, 'clearGuideUpload').mockReturnValue()
      request.auth = { credentials: { profile: { id: 'user-1', displayName: 'A User' } } }

      await convertDocument(request, h)

      expect(h.redirect).toHaveBeenCalledWith('/create-guidance/upload-guide/converting')
      expect(clearSpy).not.toHaveBeenCalled()
    })

    test('carries the converted upload, and the guide it made, over to the confirmation', async () => {
      const upload = mockUpload(validMetadata())
      mockReferenceData()
      guidesService.createGuide
        .mockResolvedValue({ code: guidesService.RESULTS.GUIDE_CREATED, guideId: 'document-1' })
      session.flashConvertedGuide.mockReturnValue()
      request.auth = { credentials: { profile: { id: 'user-1', displayName: 'A User' } } }

      await convertDocument(request, h)

      expect(session.flashConvertedGuide).toHaveBeenCalledWith(request, upload, 'document-1')
    })

    test('clears the upload from the session once the guide is created, so the next guide starts afresh', async () => {
      mockUpload(validMetadata())
      mockReferenceData()
      guidesService.createGuide
        .mockResolvedValue({ code: guidesService.RESULTS.GUIDE_CREATED })
      session.clearGuideUpload.mockReturnValue()
      request.auth = { credentials: { profile: { id: 'user-1', displayName: 'A User' } } }

      await convertDocument(request, h)

      expect(session.clearGuideUpload).toHaveBeenCalledWith(request)
    })

    test.each([
      'UPLOAD_EXPIRED',
      'PARSE_PENDING',
      'PARSE_FAILED'
    ])('keeps the upload in the session when the result is %s', async (result) => {
      mockUpload(validMetadata())
      mockReferenceData()
      stagedDocumentsService.getStagedDocumentById.mockResolvedValue(null)
      guidesService.createGuide
        .mockResolvedValue({ code: guidesService.RESULTS[result] })
      session.clearGuideUpload.mockReturnValue()
      request.auth = { credentials: { profile: { id: 'user-1', displayName: 'A User' } } }

      await convertDocument(request, h)

      expect(session.clearGuideUpload).not.toHaveBeenCalled()
    })

    test.each([
      ['its upload has expired', 'to upload it again', 'UPLOAD_EXPIRED', UPLOAD_GUIDE_URL],
      ['its parse is unfinished', 'to the Convert document button', 'PARSE_PENDING', '#convert-document'],
      ['its parse failed', 'to upload it again', 'PARSE_FAILED', UPLOAD_GUIDE_URL]
    ])('explains why the document cannot be converted when %s, with a link %s', async (_why, _where, result, href) => {
      const message = REFUSAL_MESSAGES[guidesService.RESULTS[result]]
      mockUpload(validMetadata())
      mockReferenceData()
      stagedDocumentsService.getStagedDocumentById.mockResolvedValue(null)
      guidesService.createGuide
        .mockResolvedValue({ code: guidesService.RESULTS[result] })
      request.auth = { credentials: { profile: { id: 'user-1', displayName: 'A User' } } }

      await convertDocument(request, h)

      expect(h.view).toHaveBeenCalledWith(CHECK_ANSWERS_VIEW, expect.objectContaining({
        errorList: [{ text: message, href }]
      }))
      expect(code).toHaveBeenCalledWith(statusCodes.HTTP_STATUS_BAD_REQUEST)
      expect(h.redirect).not.toHaveBeenCalled()
    })

    test('does not create the guide when an answer is missing', async () => {
      mockUpload({ guideTitle: '' })
      mockReferenceData()
      stagedDocumentsService.getStagedDocumentById.mockResolvedValue(null)

      await convertDocument(request, h)

      expect(guidesService.createGuide).not.toHaveBeenCalled()
    })

    test('re-renders check answers with an error summary when a previously valid option is no longer current', async () => {
      mockUpload(validMetadata({ schemes: ['retired-scheme'] }), 'file-1')
      mockReferenceData()
      stagedDocumentsService.getStagedDocumentById.mockResolvedValue(null)

      await convertDocument(request, h)

      expect(h.view).toHaveBeenCalledWith(CHECK_ANSWERS_VIEW, expect.objectContaining({
        errorList: expect.arrayContaining([
          expect.objectContaining({
            text: METADATA_MESSAGES.schemeRequired,
            href: '/create-guidance/upload-guide/metadata?from=check'
          })
        ])
      }))
      expect(code).toHaveBeenCalledWith(statusCodes.HTTP_STATUS_BAD_REQUEST)
    })
  })
})
