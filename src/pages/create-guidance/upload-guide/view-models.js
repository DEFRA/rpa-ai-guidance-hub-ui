import { CDP_UPLOADER_BROWSER_URL } from '../../../constants/uploader.js'

// The file field, which the error summary links to.
const FILE_FIELD_HREF = '#guidanceDocumentUpload'

/**
 * View model for the upload guidance page
 */
class UploadGuidanceViewModel {
  /**
   * @param {Object} [data={}]
   * @param {string} data.uploadId - The upload id to build the browser URL
   * @param {string|null} [data.errorMessage] - What was wrong with the last
   *   upload, if the form is shown again because of it
   * @param {string} [data.keptGuideTitle] - The title already given, if the
   *   answers of an earlier upload have been kept
   */
  constructor (data = {}) {
    this.uploadUrl = `${CDP_UPLOADER_BROWSER_URL}/${data.uploadId}`
    this.errorMessage = data.errorMessage ?? null
    this.keptGuideTitle = data.keptGuideTitle ?? null
    this.errorList = this.errorMessage ? [{ text: this.errorMessage, href: FILE_FIELD_HREF }] : []

    if (this.errorMessage) {
      this.pageTitle = `Error: ${this.pageTitle}`
    }
  }

  pageTitle = 'Upload guidance'
  page = 'upload single guidance document'
}

export {
  UploadGuidanceViewModel
}
