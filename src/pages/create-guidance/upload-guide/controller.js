import { statusCodes } from '../../../constants/status-codes.js'
import { RESULTS, startMigration, getGuideUploadProgress } from '../service.js'
import { getGuideUpload, createGuideUpload, addGuideUpload } from '../session.js'
import { STATUS_IDS, UPLOAD_STEP_MESSAGES } from './steps.js'
import { UploadGuidanceViewModel } from './view-models.js'

const UPLOAD_GUIDANCE_VIEW = 'create-guidance/upload-guide/page.njk'
const PROCESSING_URL = '/create-guidance/upload-guide/processing'
const CONVERTING_URL = '/create-guidance/upload-guide/converting'
const CHOICE_URL = '/create-guidance/upload-guide/new-or-update'

/**
 * What the upload page says, named once, so that one test holds the words and
 * the rest name them.
 */
const UPLOAD_MESSAGES = Object.freeze({
  alreadyUploaded: 'You have already uploaded a document for this guide'
})

/**
 * @private
 * What the form says of the upload it replaces. Only that it was sent with
 * no file: the processing page has already said why any other one failed.
 *
 * @param {string} [failedStatusId] - How the upload it replaces failed, if it did
 * @returns {string|null}
 */
function _errorAfter (failedStatusId) {
  return failedStatusId === STATUS_IDS.UPLOADER_NO_FILE ? UPLOAD_STEP_MESSAGES.noFile : null
}

/**
 * Render the upload form for a guide migration, initiating one if none has
 * been started yet, or the last one failed: its form is spent, so the user
 * gets a new one, which says so if the last was sent with no file. An upload
 * still being scanned sends the user back to the processing page, and one
 * being converted to the converting page; one where
 * every step, including parsing, has completed sends them on to add metadata.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 */
async function getUploadForm (request, h) {
  const upload = getGuideUpload(request) ?? createGuideUpload(request)
  const result = await startMigration(upload)

  if (result.code === RESULTS.UPLOAD_PENDING) {
    return h.redirect(PROCESSING_URL)
  }

  if (result.code === RESULTS.UPLOAD_COMPLETE && upload.isSubmitted) {
    return h.redirect(CONVERTING_URL)
  }

  if (result.code === RESULTS.UPLOAD_COMPLETE) {
    const progress = await getGuideUploadProgress(request)

    if (!progress.isComplete) {
      return h.redirect(PROCESSING_URL)
    }

    request.yar.flash('uploadNotification', UPLOAD_MESSAGES.alreadyUploaded)

    return h.redirect(CHOICE_URL)
  }

  if (result.code === RESULTS.MIGRATION_STARTED) {
    addGuideUpload(request, result.uploadId)
  }

  const uploadId = result.uploadId ?? upload.activeUploadId

  const viewModel = new UploadGuidanceViewModel({
    uploadId,
    errorMessage: _errorAfter(result.failedStatusId),
    keptGuideTitle: upload.metadata?.guideTitle
  })

  // Never kept by the browser: going back to the form after it was sent would
  // show it as it was, and cdp-uploader refuses a form sent twice.
  return h.view(UPLOAD_GUIDANCE_VIEW, viewModel)
    .header('cache-control', 'no-store')
    .code(statusCodes.HTTP_STATUS_OK)
}

export {
  getUploadForm,
  UPLOAD_MESSAGES
}
