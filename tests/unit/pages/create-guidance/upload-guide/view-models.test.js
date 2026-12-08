import { UploadGuidanceViewModel } from '../../../../../src/pages/create-guidance/upload-guide/view-models.js'
import { CDP_UPLOADER_BROWSER_URL } from '../../../../../src/constants/uploader.js'
import { UPLOAD_STEP_MESSAGES } from '../../../../fixtures/messages.js'

describe('UploadGuidanceViewModel', () => {
  test('builds the upload URL from the upload id', () => {
    const viewModel = new UploadGuidanceViewModel({ uploadId: 'u-1' })

    expect(viewModel.uploadUrl).toBe(`${CDP_UPLOADER_BROWSER_URL}/u-1`)
  })

  test('has no error, in its list or its title, for a form not shown because of one', () => {
    const viewModel = new UploadGuidanceViewModel({ uploadId: 'u-1' })

    expect(viewModel.errorMessage).toBeNull()
    expect(viewModel.errorList).toEqual([])
    expect(viewModel.pageTitle).toBe('Upload a single guidance document')
  })

  test('links the error to the file field, and says in its title that there is one', () => {
    const viewModel = new UploadGuidanceViewModel({ uploadId: 'u-1', errorMessage: UPLOAD_STEP_MESSAGES.noFile })

    expect(viewModel.errorMessage).toBe(UPLOAD_STEP_MESSAGES.noFile)
    expect(viewModel.errorList).toEqual([{ text: UPLOAD_STEP_MESSAGES.noFile, href: '#guidanceDocumentUpload' }])
    expect(viewModel.pageTitle).toBe('Error: Upload a single guidance document')
  })
})
