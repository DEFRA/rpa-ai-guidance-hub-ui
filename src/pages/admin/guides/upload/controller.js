import { statusCodes } from '../../../../constants/status-codes.js'
import * as bulkUploadService from '../../../../services/bulk-upload.js'
import { SCAN_OUTCOMES } from '../../../../services/upload-scan.js'
import * as uploadSession from '../session.js'
import { PROCESSING_URL } from '../urls.js'
import { getSessionScan } from './session-scan.js'
import { BulkUploadViewModel } from './view-models.js'

/** @import { Request, ResponseObject, ResponseToolkit } from '@hapi/hapi' */

const UPLOAD_VIEW = 'admin/guides/upload/page.njk'

/**
 * The form for a zip file, with what was wrong with the last one sent. One
 * still being scanned is followed instead, as only the session knows of it.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @returns {Promise<ResponseObject>}
 */
async function getUploadForm (request, h) {
  const scan = await getSessionScan(request)

  if (scan?.code === SCAN_OUTCOMES.SCANNING) {
    return h.redirect(PROCESSING_URL)
  }

  if (scan?.code !== SCAN_OUTCOMES.AWAITING_FILE) {
    await _startUpload(request)
  }

  const viewModel = new BulkUploadViewModel(
    uploadSession.getUploadId(request),
    uploadSession.takeUploadError(request)
  )

  // Not kept by the browser, as cdp-uploader refuses a form sent twice.
  return h
    .view(UPLOAD_VIEW, viewModel)
    .header('cache-control', 'no-store')
    .code(statusCodes.HTTP_STATUS_OK)
}

/**
 * @private
 */
async function _startUpload (request) {
  const uploadId = await bulkUploadService.startBulkUpload(PROCESSING_URL)

  uploadSession.setUploadId(request, uploadId)
}

export {
  getUploadForm
}
