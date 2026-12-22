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
const PROBLEMS_URL = '/create-guidance/upload-guide/problems'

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
 * @private
 * The page that says what stopped the conversion, for a file whose content
 * did: the page links to it, and never goes there by itself.
 *
 * @param {{statusId: string}} progress - From `getGuideUploadProgress`
 * @returns {string|null}
 */
function _problemsUrlOf (progress) {
  return progress.statusId === STATUS_IDS.PARSE_UNSUPPORTED ? PROBLEMS_URL : null
}

/**
 * Render the document upload processing page while an upload is being checked.
 *
 * Sends the user back to the upload form when there is nothing to check.
 * When every step, including parsing, has completed, the page says so and
 * stays, with a link to continue: the user moves on in their own time, with
 * or without client-side JavaScript. Likewise, a file whose content stopped
 * its conversion stays, with a link to the page that says what did.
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
  const viewModel = new UploadProcessingViewModel({ ...progress, problemsUrl: _problemsUrlOf(progress) })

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
    isError: progress.isError,
    problemsUrl: _problemsUrlOf(progress)
  }).code(statusCodes.HTTP_STATUS_OK)
}

export {
  getStatusPage,
  getStatus
}
