import { statusCodes } from '../../../../../constants/status-codes.js'
import { normalizeSelection } from '../../../../../services/reference-data.js'
import { expiredPage } from '../../expired/view.js'
import { batchUrlOf, publishingUrlOf } from '../../urls.js'
import { checkImport } from '../check-import.js'
import { publish } from '../publishing/publish.js'
import { ReviewViewModel } from './view-models.js'

/** @import { Request, ResponseObject, ResponseToolkit } from '@hapi/hapi' */
/** @import { GuideBatch } from '../../../../../services/guide-batches.js' */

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

  if (_isAllPublished(imported.batch)) {
    return h.redirect(publishingUrlOf(fileId))
  }

  return h
    .view(REVIEW_VIEW, new ReviewViewModel(imported.batch))
    .code(statusCodes.HTTP_STATUS_OK)
}

/**
 * Publish the guides selected.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @returns {Promise<ResponseObject>}
 */
async function postBatchReview (request, h) {
  const { fileId } = request.params
  const { isExpired, imported, progress } = await checkImport(request, fileId)

  if (isExpired) {
    return expiredPage(h)
  }

  if (!progress.isComplete) {
    return h.redirect(batchUrlOf(fileId))
  }

  const { batch } = imported

  if (_isAllPublished(batch)) {
    return h.redirect(publishingUrlOf(fileId))
  }

  const selected = normalizeSelection(request.payload?.guides)

  const chosen = batch.guides
    .map((guide) => guide.fileId)
    .filter((guideFileId) => selected.includes(guideFileId))

  if (!chosen.length) {
    return h
      .view(REVIEW_VIEW, ReviewViewModel.withNoneSelected(batch))
      .code(statusCodes.HTTP_STATUS_BAD_REQUEST)
  }

  return publish(request, h, chosen)
}

/**
 * @private
 * @param {GuideBatch} batch
 * @returns {boolean}
 */
function _isAllPublished (batch) {
  return batch.guides.every((guide) => guide.guideId)
}

export {
  getBatchReview,
  postBatchReview
}
