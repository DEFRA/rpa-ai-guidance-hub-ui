import { statusCodes } from '../../../../../constants/status-codes.js'
import { expiredPage } from '../../expired/view.js'
import { publishingUrlOf } from '../../urls.js'
import { getPublishing } from '../publishing/get-publishing.js'
import { publish } from '../publishing/publish.js'
import { ResultsViewModel } from './view-models.js'

/** @import { Request, ResponseObject, ResponseToolkit } from '@hapi/hapi' */

const RESULTS_VIEW = 'admin/guides/batches/results/page.njk'

/**
 * Which guides were published, and why any were not.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @returns {Promise<ResponseObject>}
 */
async function getResults (request, h) {
  const { fileId } = request.params
  const publishing = await getPublishing(request, fileId)

  if (!publishing) {
    return expiredPage(h)
  }

  if (!_hasResults(publishing)) {
    return h.redirect(publishingUrlOf(fileId))
  }

  return h
    .view(RESULTS_VIEW, new ResultsViewModel(publishing))
    .code(statusCodes.HTTP_STATUS_OK)
}

/**
 * Publish again every guide that can be tried again.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @returns {Promise<ResponseObject>}
 */
async function postRetry (request, h) {
  const { fileId } = request.params
  const publishing = await getPublishing(request, fileId)

  if (!publishing) {
    return expiredPage(h)
  }

  const retryable = publishing.unpublished
    .filter(({ failure }) => failure.canRetry)
    .map(({ guide }) => guide.fileId)

  if (!retryable.length) {
    return h.redirect(publishingUrlOf(fileId))
  }

  return publish(request, h, retryable)
}

/**
 * @private
 */
function _hasResults (publishing) {
  if (!publishing.counts.total) {
    return false
  }

  return publishing.isFinished
}

export {
  getResults,
  postRetry
}
