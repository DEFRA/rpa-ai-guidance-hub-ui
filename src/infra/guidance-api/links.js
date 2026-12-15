import { statusCodes } from '../../constants/status-codes.js'
import { guidanceApiClient } from './client.js'

/**
 * Get a guide's links to Word documents and folders, each with the address the
 * guide's content gives it and its words, and the version they are of.
 *
 * @param {string} guideId
 * @returns {Promise<{ok: boolean, status: number, data: {versionId: string|null, items: Array<{id: string, href: string, kind: string, text: string}>}}>}
 * @throws {GuidanceApiError} - When the response is not ok
 */
async function listLinks (guideId) {
  return guidanceApiClient.request(`/guides/${encodeURIComponent(guideId)}/links`)
}

/**
 * Get one of a guide's links, where it goes now, and how many links in how many
 * guides a choice for it would change.
 *
 * @param {string} guideId
 * @param {string} linkId
 * @returns {Promise<{ok: boolean, status: number, data: any}>} - not ok with 404
 *   when the guide's latest version has no such link
 * @throws {GuidanceApiError} - When the response is not ok and not a 404
 */
async function getLink (guideId, linkId) {
  return guidanceApiClient.request(
    `/guides/${encodeURIComponent(guideId)}/links/${encodeURIComponent(linkId)}`,
    { expected: [statusCodes.HTTP_STATUS_NOT_FOUND] }
  )
}

/**
 * Send a link, and every other link to its Word document, or to its folder with
 * its words, in every guide, to the guide chosen.
 *
 * @param {string} guideId
 * @param {string} linkId
 * @param {string} chosenGuideId
 * @returns {Promise<{ok: boolean, status: number, data: any}>} - where the link
 *   goes now; not ok with 404 for a link the guide has not got, 409 when a
 *   guide came from the link's Word document and none is chosen for it yet, and
 *   422 for a guide not in the hub
 * @throws {GuidanceApiError} - When the response is not ok otherwise
 */
async function chooseGuideForLink (guideId, linkId, chosenGuideId) {
  return guidanceApiClient.request(_choicePath(guideId, linkId), {
    method: 'PUT',
    body: { guideId: chosenGuideId },
    expected: [statusCodes.HTTP_STATUS_NOT_FOUND, statusCodes.HTTP_STATUS_CONFLICT, statusCodes.HTTP_STATUS_UNPROCESSABLE_ENTITY]
  })
}

/**
 * Send a link, and every other its choice reached, where it went before.
 *
 * @param {string} guideId
 * @param {string} linkId
 * @returns {Promise<{ok: boolean, status: number, data: any}>} - where the link
 *   goes now; not ok with 404 when no guide is chosen for it
 * @throws {GuidanceApiError} - When the response is not ok otherwise
 */
async function removeChoiceForLink (guideId, linkId) {
  return guidanceApiClient.request(_choicePath(guideId, linkId), {
    method: 'DELETE',
    expected: [statusCodes.HTTP_STATUS_NOT_FOUND]
  })
}

/**
 * @private
 * @param {string} guideId
 * @param {string} linkId
 * @returns {string}
 */
function _choicePath (guideId, linkId) {
  return `/guides/${encodeURIComponent(guideId)}/links/${encodeURIComponent(linkId)}/choice`
}

export {
  chooseGuideForLink,
  getLink,
  listLinks,
  removeChoiceForLink
}
