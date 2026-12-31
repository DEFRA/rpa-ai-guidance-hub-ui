import Boom from '@hapi/boom'
import Joi from 'joi'

import { requireFeature } from '../../../server/access-control/require-feature.js'

const ROLE_REQUIRED_REASON = 'upload guides in bulk'
const UUID = Joi.string().uuid().required()

/**
 * The options of a page in the bulk upload journey.
 *
 * @returns {import('@hapi/hapi').RouteOptions}
 */
function bulkUploadOptions () {
  return {
    app: { roleRequiredReason: ROLE_REQUIRED_REASON },
    pre: [requireFeature('guideManagement')]
  }
}

/**
 * The options of a page whose address names a zip file.
 *
 * @returns {import('@hapi/hapi').RouteOptions}
 */
function batchOptions () {
  return _optionsWithIds({ fileId: UUID })
}

/**
 * The options of a page whose address names a guide in a zip file.
 *
 * @returns {import('@hapi/hapi').RouteOptions}
 */
function batchGuideOptions () {
  return _optionsWithIds({ fileId: UUID, guideFileId: UUID })
}

/**
 * An id that is not a uuid is not found, so none can reach another API route.
 *
 * @private
 */
function _optionsWithIds (ids) {
  return {
    ...bulkUploadOptions(),
    validate: {
      params: Joi.object(ids),
      failAction: () => { throw Boom.notFound() }
    }
  }
}

export {
  batchGuideOptions,
  batchOptions,
  bulkUploadOptions
}
