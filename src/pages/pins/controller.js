import Boom from '@hapi/boom'

import { METRICS } from '../../constants/metrics.js'
import { statusCodes } from '../../constants/status-codes.js'
import { countMetric } from '../../infra/metrics.js'
import { rememberPinNotSaved } from '../../server/pin-not-saved.js'
import * as guidesService from '../../services/guides.js'
import * as usersService from '../../services/users.js'
import { backTo } from '../common/relative-href.js'

// Where the side navigation lists the pinned guides.
const PINNED_SECTION = 'side-nav-pinned'

// The title of the layout's notice that a pin was not saved (layout.njk).
const NOT_SAVED_NOTICE = 'pin-not-saved-title'

/**
 * @private
 * @param {boolean} pin - Whether the form pins, not unpins
 * @returns {string} The metric for the change
 */
function _pinMetric (pin) {
  if (pin) {
    return METRICS.PIN_ADDED
  }

  return METRICS.PIN_REMOVED
}

/**
 * @private
 * @param {string} [section] - The anchor of the section pinned
 * @param {string} [sectionId] - The id of the section unpinned
 * @returns {'section'|'guide'} What the form pins or unpins
 */
function _pinTarget (section, sectionId) {
  if (section || sectionId) {
    return 'section'
  }

  return 'guide'
}

/**
 * Pin a guide, or a section of it, at the top, or unpin it from where the
 * page showed it, then go back to the page, where the form says: to the star,
 * or the section's heading, which is not always at its section's anchor. A page that showed pins which have changed since changes nothing,
 * and the page shows them as they now are. A change that was not saved goes
 * back to the page's notice that says so.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 * @throws {Boom.Boom} 404 when pinning a section the guide does not have
 */
async function postPinToggle (request, h) {
  const { pin, sectionId, section, returnTo, anchor } = request.payload

  const changed = await _applyPinChange(request, request.payload)

  if (!changed) {
    rememberPinNotSaved(request)

    return h.redirect(backTo(returnTo, NOT_SAVED_NOTICE))
  }

  countMetric(_pinMetric(pin), { Target: _pinTarget(section, sectionId) })

  return h.redirect(backTo(returnTo, anchor && encodeURIComponent(anchor)))
}

/**
 * @private
 * @param {import('@hapi/hapi').Request} request
 * @param {object} options - The form's payload
 * @returns {Promise<boolean>} Whether the pins changed
 * @throws {Boom.Boom} 404 when pinning a section the guide does not have
 */
async function _applyPinChange (request, options) {
  const { guideId, pin, position, sectionId, section } = options

  if (!pin) {
    return usersService.unpin(request, guideId, position, sectionId ?? null)
  }

  if (!section) {
    return usersService.pin(request, guideId, null)
  }

  return usersService.pin(request, guideId, await _sectionOf(guideId, section))
}

/**
 * @private
 * @param {string} guideId
 * @param {string} anchor - The section's
 * @returns {Promise<{section: string, heading: string}>} The section, with its
 *   heading as the guide has it now
 * @throws {Boom.Boom} 404 when the guide has no heading there
 */
async function _sectionOf (guideId, anchor) {
  const heading = await guidesService.headingOf(guideId, anchor)

  if (!heading) {
    throw Boom.notFound()
  }

  return { section: anchor, heading: heading.title }
}

/**
 * Move a pinned guide from where the page showed it, then go back to the
 * page's pinned guides. A script that moved it in the page already is answered
 * with nothing to show, or with a conflict when the pins have changed since
 * the page showed them, so it can show them as they now are.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 */
async function postPinOrder (request, h) {
  const { order, from, to, returnTo } = request.payload

  const moved = await usersService.movePin(request, order, from, to)

  if (!returnTo) {
    return h.response().code(moved ? statusCodes.HTTP_STATUS_NO_CONTENT : statusCodes.HTTP_STATUS_CONFLICT)
  }

  return h.redirect(backTo(returnTo, PINNED_SECTION))
}

export {
  postPinOrder,
  postPinToggle
}
