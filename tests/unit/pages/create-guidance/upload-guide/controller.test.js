import { statusCodes } from '../../../../../src/constants/status-codes.js'

vi.mock('../../../../../src/pages/create-guidance/service.js', async () => {
  const { RESULTS } = await import('../../../../../src/pages/create-guidance/service.js')
  return {
    RESULTS,
    startMigration: vi.fn(),
    getGuideUploadProgress: vi.fn()
  }
})

vi.mock('../../../../../src/pages/create-guidance/session.js', () => ({
  getGuideUpload: vi.fn(),
  createGuideUpload: vi.fn(),
  addGuideUpload: vi.fn()
}))

import { RESULTS, startMigration, getGuideUploadProgress } from '../../../../../src/pages/create-guidance/service.js'
import { getGuideUpload, createGuideUpload, addGuideUpload } from '../../../../../src/pages/create-guidance/session.js'
import { getUploadForm } from '../../../../../src/pages/create-guidance/upload-guide/controller.js'
import { UPLOAD_MESSAGES, UPLOAD_STEP_MESSAGES } from '../../../../fixtures/messages.js'

const UPLOAD_GUIDANCE_VIEW = 'create-guidance/upload-guide/page.njk'

describe('uploadGuideController', () => {
  let request, h, code, header

  beforeEach(() => {
    request = { yar: { flash: vi.fn() } }
    code = vi.fn()
    header = vi.fn(() => ({ code }))
    h = {
      view: vi.fn(() => ({ header })),
      redirect: vi.fn(() => ({ redirected: true }))
    }
    vi.clearAllMocks()
  })

  describe('getUploadForm', () => {
    describe('when no migration has been started', () => {
      beforeEach(() => {
        getGuideUpload.mockReturnValue(null)
        createGuideUpload.mockReturnValue({ activeUploadId: null })
        startMigration.mockResolvedValue({ code: RESULTS.MIGRATION_STARTED, uploadId: 'new-upload-id' })
      })

      test('creates a new guide upload session', async () => {
        await getUploadForm(request, h)

        expect(createGuideUpload).toHaveBeenCalledWith(request)
      })

      test('records the newly started upload in session', async () => {
        await getUploadForm(request, h)

        expect(addGuideUpload).toHaveBeenCalledWith(request, 'new-upload-id')
      })

      test('renders the upload form with a view model built from the new upload', async () => {
        await getUploadForm(request, h)

        expect(h.view).toHaveBeenCalledWith(UPLOAD_GUIDANCE_VIEW, expect.objectContaining({
          page: 'upload single guidance document',
          pageTitle: 'Upload guidance',
          uploadUrl: expect.stringContaining('/new-upload-id')
        }))
      })

      test('responds with 200', async () => {
        await getUploadForm(request, h)

        expect(code).toHaveBeenCalledWith(statusCodes.HTTP_STATUS_OK)
      })

      test('tells the browser not to keep the form', async () => {
        await getUploadForm(request, h)

        expect(header).toHaveBeenCalledWith('cache-control', 'no-store')
      })
    })

    describe('when the upload has already scanned clean', () => {
      beforeEach(() => {
        getGuideUpload.mockReturnValue({ activeUploadId: 'u-1' })
        startMigration.mockResolvedValue({ code: RESULTS.UPLOAD_COMPLETE })
        getGuideUploadProgress.mockResolvedValue({ isComplete: true })
      })

      test('flashes a notification explaining why', async () => {
        await getUploadForm(request, h)

        expect(request.yar.flash).toHaveBeenCalledWith('uploadNotification', UPLOAD_MESSAGES.alreadyUploaded)
      })

      test('redirects to the new-or-update question', async () => {
        const result = await getUploadForm(request, h)

        expect(h.redirect).toHaveBeenCalledWith('/create-guidance/upload-guide/new-or-update')
        expect(result).toEqual(h.redirect())
      })

      test('does not record a new upload in session', async () => {
        await getUploadForm(request, h)

        expect(addGuideUpload).not.toHaveBeenCalled()
      })
    })

    test('goes to the converting page once submitted', async () => {
      getGuideUpload.mockReturnValue({ activeUploadId: 'u-1', isSubmitted: true })
      startMigration.mockResolvedValue({ code: RESULTS.UPLOAD_COMPLETE })

      await getUploadForm(request, h)

      expect(h.redirect).toHaveBeenCalledWith('/create-guidance/upload-guide/converting')
      expect(request.yar.flash).not.toHaveBeenCalled()
    })

    describe('when the upload has scanned clean but parsing is still in progress', () => {
      beforeEach(() => {
        getGuideUpload.mockReturnValue({ activeUploadId: 'u-1' })
        startMigration.mockResolvedValue({ code: RESULTS.UPLOAD_COMPLETE })
        getGuideUploadProgress.mockResolvedValue({ isComplete: false })
      })

      test('redirects to the processing page instead of metadata', async () => {
        const result = await getUploadForm(request, h)

        expect(h.redirect).toHaveBeenCalledWith('/create-guidance/upload-guide/processing')
        expect(result).toEqual(h.redirect())
      })

      test('does not flash a notification', async () => {
        await getUploadForm(request, h)

        expect(request.yar.flash).not.toHaveBeenCalled()
      })
    })

    describe('when the upload is still being scanned', () => {
      beforeEach(() => {
        getGuideUpload.mockReturnValue({ activeUploadId: 'u-1' })
        startMigration.mockResolvedValue({ code: RESULTS.UPLOAD_PENDING })
      })

      test('redirects to the processing page', async () => {
        const result = await getUploadForm(request, h)

        expect(h.redirect).toHaveBeenCalledWith('/create-guidance/upload-guide/processing')
        expect(result).toEqual(h.redirect())
      })

      test('does not flash a notification or record a new upload', async () => {
        await getUploadForm(request, h)

        expect(request.yar.flash).not.toHaveBeenCalled()
        expect(addGuideUpload).not.toHaveBeenCalled()
      })
    })

    describe('when the previous upload failed and a fresh one has been started', () => {
      beforeEach(() => {
        getGuideUpload.mockReturnValue({ activeUploadId: 'u-1' })
        startMigration.mockResolvedValue({ code: RESULTS.MIGRATION_STARTED, uploadId: 'u-2', failedStatusId: 'uploader:rejected' })
      })

      test('records the fresh upload and renders the form for it', async () => {
        await getUploadForm(request, h)

        expect(addGuideUpload).toHaveBeenCalledWith(request, 'u-2')
        expect(h.view).toHaveBeenCalledWith(UPLOAD_GUIDANCE_VIEW, expect.objectContaining({
          uploadUrl: expect.stringContaining('/u-2')
        }))
        expect(h.redirect).not.toHaveBeenCalled()
      })

      test('renders the form with no error, as the processing page has said why it failed', async () => {
        await getUploadForm(request, h)

        expect(h.view).toHaveBeenCalledWith(UPLOAD_GUIDANCE_VIEW, expect.objectContaining({
          errorMessage: null,
          errorList: []
        }))
      })
    })

    describe('when the previous upload was sent with no file and a fresh one has been started', () => {
      beforeEach(() => {
        getGuideUpload.mockReturnValue({ activeUploadId: 'u-1' })
        startMigration.mockResolvedValue({ code: RESULTS.MIGRATION_STARTED, uploadId: 'u-2', failedStatusId: 'uploader:no-file' })
      })

      test('renders the form for the fresh upload, asking for a document, with the error linked to the file field', async () => {
        await getUploadForm(request, h)

        expect(h.view).toHaveBeenCalledWith(UPLOAD_GUIDANCE_VIEW, expect.objectContaining({
          uploadUrl: expect.stringContaining('/u-2'),
          errorMessage: UPLOAD_STEP_MESSAGES.noFile,
          errorList: [{ text: UPLOAD_STEP_MESSAGES.noFile, href: '#guidanceDocumentUpload' }]
        }))
      })
    })

    describe('when an upload is available to fill in', () => {
      beforeEach(() => {
        getGuideUpload.mockReturnValue({ activeUploadId: 'u-1' })
        startMigration.mockResolvedValue({ code: RESULTS.UPLOAD_AVAILABLE })
      })

      test('does not create or record a new upload in session', async () => {
        await getUploadForm(request, h)

        expect(createGuideUpload).not.toHaveBeenCalled()
        expect(addGuideUpload).not.toHaveBeenCalled()
      })

      test('renders the upload form with a view model built from the active upload', async () => {
        await getUploadForm(request, h)

        expect(h.view).toHaveBeenCalledWith(UPLOAD_GUIDANCE_VIEW, expect.objectContaining({
          page: 'upload single guidance document',
          pageTitle: 'Upload guidance',
          uploadUrl: expect.stringContaining('/u-1')
        }))
      })

      test('responds with 200', async () => {
        await getUploadForm(request, h)

        expect(code).toHaveBeenCalledWith(statusCodes.HTTP_STATUS_OK)
      })
    })
  })
})
