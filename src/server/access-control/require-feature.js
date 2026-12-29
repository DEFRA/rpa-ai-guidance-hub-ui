import Boom from '@hapi/boom'

import { config } from '../../config/config.js'

/**
 * A route `pre` that answers Not Found while a feature flag is off. The flag is
 * read on each request.
 *
 * @param {string} name - The flag's key in config's `featureFlags`
 * @returns {import('@hapi/hapi').RouteOptionsPreObject}
 */
function requireFeature (name) {
  return {
    method: (_request, h) => {
      if (!config.get(`featureFlags.${name}`)) {
        throw Boom.notFound()
      }

      return h.continue
    }
  }
}

export { requireFeature }
