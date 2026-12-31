import { statusCodes } from '../../../../../constants/status-codes.js'
import { expiredProgress } from '../../checking/progress.js'
import { expiredPage } from '../../expired/view.js'
import { batchUrlOf, resultsUrlOf } from '../../urls.js'
import { getPublishing } from './get-publishing.js'
import { PublishingViewModel, publishingProgressOf } from './view-models.js'

/** @import { Request, ResponseObject, ResponseToolkit } from '@hapi/hapi' */

const PUBLISHING_VIEW = 'admin/guides/batches/publishing/page.njk'

/**
 * Follow guides while they are published, then go on to the results.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @returns {Promise<ResponseObject>}
 */
async function getPublishingPage (request, h) {
  const { fileId } = request.params
  const publishing = await getPublishing(request, fileId)

  if (!publishing) {
    return expiredPage(h)
  }

  if (!publishing.counts.total) {
    return h.redirect(batchUrlOf(fileId))
  }

  if (publishing.isFinished) {
    return h.redirect(resultsUrlOf(fileId))
  }

  return h
    .view(PUBLISHING_VIEW, new PublishingViewModel(fileId, publishing))
    .code(statusCodes.HTTP_STATUS_OK)
}

/**
 * JSON progress, polled by the page above.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @returns {Promise<ResponseObject>}
 */
async function getPublishingStatus (request, h) {
  const publishing = await getPublishing(request, request.params.fileId)

  const progress = publishing
    ? publishingProgressOf(publishing)
    : expiredProgress()

  return h.response(progress).code(statusCodes.HTTP_STATUS_OK)
}

export {
  getPublishingPage,
  getPublishingStatus
}
