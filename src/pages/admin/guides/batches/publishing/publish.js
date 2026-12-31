import * as guideBatches from '../../../../../services/guide-batches.js'
import { expiredPage } from '../../expired/view.js'
import { recordPublishing } from '../../session.js'
import { batchUrlOf, publishingUrlOf } from '../../urls.js'

/** @import { Request, ResponseObject, ResponseToolkit } from '@hapi/hapi' */

const { RESULTS } = guideBatches

/**
 * Start publishing guides from a zip file, then follow them. The API never
 * saves a guide twice, so asking again is safe.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @param {string[]} chosen - The guides' file ids
 * @returns {Promise<ResponseObject>}
 * @throws {GuidanceApiError}
 */
async function publish (request, h, chosen) {
  const { fileId } = request.params

  const { code, refused } = await guideBatches.convertGuides(fileId, {
    fileIds: chosen,
    user: request.auth.credentials.profile
  })

  if (code === RESULTS.BATCH_NOT_FOUND) {
    return expiredPage(h)
  }

  if (code === RESULTS.BATCH_NOT_READY) {
    return h.redirect(batchUrlOf(fileId))
  }

  recordPublishing(request, fileId, { chosen, refused })

  return h.redirect(publishingUrlOf(fileId))
}

export {
  publish
}
