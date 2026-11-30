import Boom from '@hapi/boom'

import { statusCodes } from '../../../constants/status-codes.js'
import { chooseGuideForLink, getLink, removeChoiceForLink } from '../../../infra/guidance-api/links.js'
import { guidesTitledLike } from '../../../services/guides.js'
import { LinkViewModel } from './view-model.js'

const LINK_VIEW = 'guide/links/page.njk'

/** The flash that carries, to the guide's page, where a link goes now. */
const LINK_CHOSEN = 'guideLinkChosen'

const NOT_CHOSEN = 'Select the guide this link should go to'
const MATCHED = 'A guide in the hub came from this link\'s Word document, so it goes there'
const GONE = 'The guide you chose is no longer in the hub. Choose another.'

// The API's refusals of a choice, as the page says them.
const REFUSALS = new Map([
  [statusCodes.HTTP_STATUS_CONFLICT, MATCHED],
  [statusCodes.HTTP_STATUS_UNPROCESSABLE_ENTITY, GONE]
])

/**
 * @private
 * @param {import('@hapi/hapi').Request} request
 * @returns {Promise<Object>} The link, as the API answers it
 * @throws {Boom.Boom} 404 when the guide's latest version has no such link
 */
async function _linkOf (request) {
  const { guideId, linkId } = request.params
  const { ok, data } = await getLink(guideId, linkId)

  if (!ok) {
    throw Boom.notFound()
  }

  return data
}

/**
 * @private
 * @param {import('@hapi/hapi').Request} request
 * @param {Object} link
 * @param {{q?: string, error?: string}} [choosing] - The words searched for,
 *   the link's own at first, and why a choice was refused
 * @returns {Promise<LinkViewModel>}
 */
async function _page (request, link, { q = link.text, error } = {}) {
  const viewModel = new LinkViewModel(request.params, link, { q, error })

  return viewModel.canChoose ? viewModel.withGuides(await guidesTitledLike(q)) : viewModel
}

/**
 * A link's own page: what it is, where it goes now and why, how far a choice
 * for it would reach, and the guides it could be sent to, found by title.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 * @throws {Boom.Boom} 404 when the guide's latest version has no such link
 */
async function getLinkPage (request, h) {
  const link = await _linkOf(request)
  const q = typeof request.query.q === 'string' ? request.query.q : link.text

  return h
    .view(LINK_VIEW, await _page(request, link, { q }))
    .code(statusCodes.HTTP_STATUS_OK)
}

/**
 * Send the link, and every other its choice reaches, to the guide chosen, then
 * go back to the guide.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 * @throws {Boom.Boom} 404 when the guide's latest version has no such link
 */
async function postChoice (request, h) {
  const { guideId, linkId } = request.params
  const { guideId: chosen, q = '' } = request.payload ?? {}

  if (!chosen) {
    const link = await _linkOf(request)

    return h
      .view(LINK_VIEW, await _page(request, link, { q, error: NOT_CHOSEN }))
      .code(statusCodes.HTTP_STATUS_BAD_REQUEST)
  }

  const { ok, status, data } = await chooseGuideForLink(guideId, linkId, chosen)

  if (status === statusCodes.HTTP_STATUS_NOT_FOUND) {
    throw Boom.notFound()
  }

  if (!ok) {
    const link = await _linkOf(request)

    return h
      .view(LINK_VIEW, await _page(request, link, { q, error: REFUSALS.get(status) }))
      .code(status)
  }

  request.yar.flash(LINK_CHOSEN, { guideId, text: `‘${data.text}’ now goes to ‘${data.goesTo?.title ?? 'a guide in the hub'}’` })

  return h.redirect(`/guides/${encodeURIComponent(guideId)}`)
}

/**
 * Send the link, and every other its choice reached, where it went before the
 * choice, then show it again.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 * @throws {Boom.Boom} 404 when the link has no choice, or the guide no such link
 */
async function postRemoveChoice (request, h) {
  const { guideId, linkId } = request.params
  const { ok } = await removeChoiceForLink(guideId, linkId)

  if (!ok) {
    throw Boom.notFound()
  }

  return h.redirect(`/guides/${encodeURIComponent(guideId)}/links/${encodeURIComponent(linkId)}`)
}

export {
  LINK_CHOSEN,
  getLinkPage,
  postChoice,
  postRemoveChoice
}
