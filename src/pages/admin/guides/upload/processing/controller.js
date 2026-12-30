import { statusCodes } from '../../../../../constants/status-codes.js'
import { SCAN_OUTCOMES } from '../../../../../services/upload-scan.js'
import { checkImport } from '../../batches/check-import.js'
import * as checkingProgress from '../../checking/progress.js'
import { CHECKING_VIEW, CheckingViewModel } from '../../checking/view-models.js'
import { expiredPage } from '../../expired/view.js'
import { flashUploadError, recordScanned } from '../../session.js'
import { PROCESSING_URL, UPLOAD_URL, batchUrlOf } from '../../urls.js'
import { getSessionScan } from '../session-scan.js'

/** @import { Request, ResponseObject, ResponseToolkit } from '@hapi/hapi' */

/**
 * Follow the session's zip file while it is scanned. cdp-uploader sends the
 * browser here once it has the file.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @returns {Promise<ResponseObject>}
 */
async function getProcessingPage (request, h) {
  const scan = await getSessionScan(request)

  if (!scan) {
    return h.redirect(UPLOAD_URL)
  }

  if (scan.code === SCAN_OUTCOMES.MISSING) {
    return expiredPage(h)
  }

  if (scan.code === SCAN_OUTCOMES.CLEAN) {
    recordScanned(request, scan.fileId)

    return h.redirect(batchUrlOf(scan.fileId))
  }

  if (scan.code === SCAN_OUTCOMES.SCANNING) {
    const progress = checkingProgress.scanProgressOf(scan)

    return h
      .view(CHECKING_VIEW, new CheckingViewModel(PROCESSING_URL, progress))
      .code(statusCodes.HTTP_STATUS_OK)
  }

  const fileError = checkingProgress.fileErrorOf(scan)

  if (fileError) {
    flashUploadError(request, fileError)
  }

  return h.redirect(UPLOAD_URL)
}

/**
 * JSON progress for the page above, on to the end of the API's checks, so
 * that the page need not change address part way.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @returns {Promise<ResponseObject>}
 */
async function getProcessingStatus (request, h) {
  const scan = await getSessionScan(request)

  if (!scan) {
    return h
      .response(checkingProgress.expiredProgress())
      .code(statusCodes.HTTP_STATUS_OK)
  }

  if (scan.code !== SCAN_OUTCOMES.CLEAN) {
    return h
      .response(checkingProgress.scanProgressOf(scan))
      .code(statusCodes.HTTP_STATUS_OK)
  }

  recordScanned(request, scan.fileId)

  const { progress } = await checkImport(request, scan.fileId)

  return h.response(progress).code(statusCodes.HTTP_STATUS_OK)
}

export {
  getProcessingPage,
  getProcessingStatus
}
