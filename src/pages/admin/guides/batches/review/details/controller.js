import Boom from '@hapi/boom'

import { statusCodes } from '../../../../../../constants/status-codes.js'
import * as referenceData from '../../../../../../services/reference-data.js'
import { expiredPage } from '../../../expired/view.js'
import { batchUrlOf } from '../../../urls.js'
import { checkImport } from '../../check-import.js'
import { GuideDetailsViewModel } from './view-models.js'

/** @import { Request, ResponseObject, ResponseToolkit } from '@hapi/hapi' */
/** @import { ReferenceOptions } from './view-models.js' */

const DETAILS_VIEW = 'admin/guides/batches/review/details/page.njk'

/**
 * What the manifest says of one guide in a checked zip file.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @returns {Promise<ResponseObject>}
 */
async function getGuideDetails (request, h) {
  const { fileId, guideFileId } = request.params
  const { isExpired, imported, progress } = await checkImport(request, fileId)

  if (isExpired) {
    return expiredPage(h)
  }

  if (!progress.isComplete) {
    return h.redirect(batchUrlOf(fileId))
  }

  const guide = imported.batch.guides.find(
    (candidate) => candidate.fileId === guideFileId
  )

  if (!guide) {
    throw Boom.notFound()
  }

  const viewModel = new GuideDetailsViewModel(guide, {
    fileId,
    referenceOptions: await _getReferenceOptions()
  })

  return h
    .view(DETAILS_VIEW, viewModel)
    .code(statusCodes.HTTP_STATUS_OK)
}

/**
 * @private
 * @returns {Promise<ReferenceOptions>}
 */
async function _getReferenceOptions () {
  const [schemes, systems, audience] = await Promise.all([
    referenceData.getSchemes(),
    referenceData.getSystems(),
    referenceData.getAudiences()
  ])

  return { schemes, systems, audience }
}

export {
  getGuideDetails
}
