import Boom from '@hapi/boom'
import Joi from 'joi'

import { requireFeature } from '../../../server/access-control/require-feature.js'

const ROLE_REQUIRED_REASON = 'upload guides in bulk'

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
 * The options of a page whose address names a zip file. An id that is not
 * a uuid is not found, so none can reach another API route.
 *
 * @returns {import('@hapi/hapi').RouteOptions}
 */
function batchOptions () {
  return {
    ...bulkUploadOptions(),
    validate: {
      params: Joi.object({ fileId: Joi.string().uuid().required() }),
      failAction: () => { throw Boom.notFound() }
    }
  }
}

export {
  batchOptions,
  bulkUploadOptions
}
