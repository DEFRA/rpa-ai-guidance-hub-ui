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

export {
  getLink,
  listLinks
}
