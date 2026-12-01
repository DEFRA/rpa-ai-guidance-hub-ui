import Boom from '@hapi/boom'

import { statusCodes } from '../../../constants/status-codes.js'
import { getLink } from '../../../infra/guidance-api/links.js'
import { LinkViewModel } from './view-model.js'

const LINK_VIEW = 'guide/links/page.njk'

/**
 * A link's own page: what it is, where it goes now and why, and how far a
 * choice for it would reach.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 * @throws {Boom.Boom} 404 when the guide's latest version has no such link
 */
async function getLinkPage (request, h) {
  const { guideId, linkId } = request.params
  const { ok, data } = await getLink(guideId, linkId)

  if (!ok) {
    throw Boom.notFound()
  }

  return h
    .view(LINK_VIEW, new LinkViewModel(guideId, data))
    .code(statusCodes.HTTP_STATUS_OK)
}

export {
  getLinkPage
}
