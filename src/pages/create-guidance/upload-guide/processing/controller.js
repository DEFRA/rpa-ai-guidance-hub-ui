import { statusCodes } from '../../../../constants/status-codes.js'
import { getGuideUpload } from '../../session.js'
import {
  getGuideUploadProgress,
  getUploadOutcome,
  RESULTS
} from '../../service.js'
import { STATUS_IDS } from '../steps.js'
import { UploadProcessingViewModel } from './view-models.js'

const PROCESSING_VIEW = 'create-guidance/upload-guide/processing/page.njk'
const UPLOAD_GUIDE_URL = '/create-guidance/upload-guide'
const CHOICE_URL = '/create-guidance/upload-guide/new-or-update'

/**
 * @private
 * Whether the upload form is the place for the upload: when there is none,
 * when its form has not been sent yet, and when it was sent with no file,
 * which the form itself says, beside the field that puts it right.
 *
 * @param {{code: string, failure?: {statusId: string}}} outcome - From `getUploadOutcome`
 * @returns {boolean}
 */
function _belongsOnUploadForm (outcome) {
  return outcome.code === RESULTS.NO_UPLOAD ||
    outcome.code === RESULTS.UPLOAD_AVAILABLE ||
    outcome.failure?.statusId === STATUS_IDS.UPLOADER_NO_FILE
}

/**
 * Render the document upload processing page while an upload is being checked.
 *
 * Sends the user back to the upload form when there is nothing to check, and
 * straight on to whether it is a new guide when every step, including parsing,
 * has completed, so neither depends on client-side JavaScript.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 */
async function getStatusPage (request, h) {
  const outcome = await getUploadOutcome(request)

  if (_belongsOnUploadForm(outcome)) {
    return h.redirect(UPLOAD_GUIDE_URL)
  }

  const progress = await getGuideUploadProgress(request, { status: outcome.status })

  if (progress.isComplete) {
    return h.redirect(CHOICE_URL)
  }

  const viewModel = new UploadProcessingViewModel(progress)

  return h.view(PROCESSING_VIEW, viewModel)
    .code(statusCodes.HTTP_STATUS_OK)
}

/**
 * JSON progress for the session's active upload, polled by the processing
 * page. The upload is always the one in the caller's session - never one
 * named by the client.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 */
async function getStatus (request, h) {
  if (!getGuideUpload(request)?.hasUpload()) {
    return h.response({ message: 'No active upload found' })
      .code(statusCodes.HTTP_STATUS_BAD_REQUEST)
  }

  const progress = await getGuideUploadProgress(request)

  return h.response({
    percentage: progress.percentage,
    label: progress.label,
    message: progress.message,
    detail: progress.detail,
    isComplete: progress.isComplete,
    isError: progress.isError
  }).code(statusCodes.HTTP_STATUS_OK)
}

export {
  getStatusPage,
  getStatus
}
