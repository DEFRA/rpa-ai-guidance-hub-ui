import { statusCodes } from '../../../../constants/status-codes.js'
import { CHECKING_VIEW, CheckingViewModel } from '../checking/view-models.js'
import { expiredPage } from '../expired/view.js'
import { batchUrlOf, reviewUrlOf } from '../urls.js'
import { checkImport } from './check-import.js'

/** @import { Request, ResponseObject, ResponseToolkit } from '@hapi/hapi' */

/**
 * Follow a scanned zip file while the API checks it. One with problems leads
 * on to them, and one without to its guides.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @returns {Promise<ResponseObject>}
 */
async function getBatchPage (request, h) {
  const { fileId } = request.params
  const { isExpired, progress } = await checkImport(request, fileId)

  if (isExpired) {
    return expiredPage(h)
  }

  if (progress.problemsUrl) {
    return h.redirect(progress.problemsUrl)
  }

  if (progress.isComplete) {
    return h.redirect(reviewUrlOf(fileId))
  }

  return h
    .view(CHECKING_VIEW, new CheckingViewModel(batchUrlOf(fileId), progress))
    .code(statusCodes.HTTP_STATUS_OK)
}

/**
 * JSON progress, polled by the page above.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @returns {Promise<ResponseObject>}
 */
async function getBatchStatus (request, h) {
  const { progress } = await checkImport(request, request.params.fileId)

  return h.response(progress).code(statusCodes.HTTP_STATUS_OK)
}

export {
  getBatchPage,
  getBatchStatus
}
