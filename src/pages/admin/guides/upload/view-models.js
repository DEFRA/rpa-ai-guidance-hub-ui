import { CDP_UPLOADER_BROWSER_URL } from '../../../../constants/uploader.js'

const FILE_FIELD_ID = 'guidesZipFile'

const EXAMPLE_MANIFEST = `{
  "defaults": {
    "schemes": ["Countryside Stewardship"],
    "owner": "owner@example.com",
    "goal": "Process a claim",
    "requirements": "Know the scheme",
    "systems": ["CRM"],
    "audience": ["Processor"]
  },
  "guides": [
    {
      "file": "Claims.docx",
      "versionNumber": "1.0",
      "sourceLink": "https://example.sharepoint.com/Claims.docx"
    }
  ]
}`

/**
 * View model for the "Upload guides in bulk" page.
 */
class BulkUploadViewModel {
  /**
   * @param {string} uploadId
   * @param {string|null} errorMessage - What was wrong with the last file sent
   */
  constructor (uploadId, errorMessage) {
    this.formUrl = `${CDP_UPLOADER_BROWSER_URL}/${uploadId}`
    this.errorMessage = errorMessage

    if (errorMessage) {
      this.errorList = [{ text: errorMessage, href: `#${FILE_FIELD_ID}` }]
      this.pageTitle = `Error: ${this.pageTitle}`
    }
  }

  pageTitle = 'Upload guides in bulk'
  page = 'upload guides in bulk'
  fileFieldId = FILE_FIELD_ID
  exampleManifest = EXAMPLE_MANIFEST
  errorList = []
}

export {
  BulkUploadViewModel
}
