const POLL_URL = '/create-guidance/upload-guide/converting/status'
const CONVERTING_URL = '/create-guidance/upload-guide/converting'
const CHECK_ANSWERS_URL = '/create-guidance/upload-guide/metadata/check-answers'
const UPLOAD_GUIDE_URL = '/create-guidance/upload-guide'
const PROBLEMS_URL = '/create-guidance/upload-guide/problems'

/**
 * View model for the "Converting your document" page, which follows the
 * save of a converted document with a progress bar.
 */
class ConvertingViewModel {
  /**
   * @param {Object} [data={}]
   * @param {string} [data.label] - User-facing progress label
   * @param {number} [data.percentage] - Progress bar percentage (0-100)
   * @param {boolean} [data.isError] - Whether the save failed
   * @param {string|null} [data.message] - User-facing explanation of an error
   * @param {string|null} [data.detail] - What to do about it
   * @param {string|null} [data.problemsUrl]
   * @param {boolean} [data.uploadAgain] - Whether only a new upload can put
   *   the failure right
   */
  constructor (data = {}) {
    const {
      label = 'Starting to convert the document',
      percentage = 0,
      isError = false,
      message = null,
      detail = null,
      problemsUrl = null,
      uploadAgain = false
    } = data

    this.pollUrl = POLL_URL
    // Where the page's links go, to check progress and to continue once the
    // save is complete: this page, which then confirms the guide, so that
    // happens in one place with or without JavaScript.
    this.convertingUrl = CONVERTING_URL
    this.checkAnswersUrl = CHECK_ANSWERS_URL
    this.uploadUrl = UPLOAD_GUIDE_URL

    this.label = label
    this.percentage = percentage
    this.isError = isError
    this.errorMessage = isError ? message : null
    this.errorDetail = isError ? detail : null
    this.problemsUrl = PROBLEMS_URL
    this.showProblems = isError && Boolean(problemsUrl)
    this.showUploadAgain = isError && !problemsUrl && uploadAgain
    this.showRetry = isError && !problemsUrl && !uploadAgain

    this.pageTitle = isError ? 'Error: Converting your document' : 'Converting your document'
  }

  page = 'converting'
}

export {
  ConvertingViewModel
}
