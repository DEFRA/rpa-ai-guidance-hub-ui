import { statusCodes } from '../../../../../constants/status-codes.js'
import { expiredPage } from '../../expired/view.js'
import { batchUrlOf } from '../../urls.js'
import { checkImport } from '../check-import.js'
import { ReviewViewModel } from './view-models.js'

/** @import { Request, ResponseObject, ResponseToolkit } from '@hapi/hapi' */

const REVIEW_VIEW = 'admin/guides/batches/review/page.njk'

/**
 * The guides in a checked zip file. One still being checked, or with problems,
 * goes back to its own address, which leads on to the right page.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @returns {Promise<ResponseObject>}
 */
async function getBatchReview (request, h) {
  const { fileId } = request.params
  const { isExpired, imported, progress } = await checkImport(request, fileId)

  if (isExpired) {
    return expiredPage(h)
  }

  if (!progress.isComplete) {
    return h.redirect(batchUrlOf(fileId))
  }

  return h
    .view(REVIEW_VIEW, new ReviewViewModel(imported.batch))
    .code(statusCodes.HTTP_STATUS_OK)
}

export {
  getBatchReview
}
