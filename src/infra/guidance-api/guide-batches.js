import { statusCodes } from '../../constants/status-codes.js'
import { guidanceApiClient } from './client.js'

// The API starts a few guides at a time before it answers.
const CONVERSION_TIMEOUT_MS = 30000

/**
 * @typedef {Object} Person
 * @property {string} id
 * @property {string} displayName
 */

/**
 * @typedef {Object} GuideConversion
 * @property {string[]} fileIds - The chosen guides'
 * @property {Person} convertedBy
 */

/**
 * List the batches of guides that have not expired, newest first.
 *
 * @returns {Promise<{ok: boolean, status: number, data: any}>} - data is
 *   `{ batches }`
 * @throws {GuidanceApiError} - When response is not ok
 */
async function listGuideBatches () {
  return guidanceApiClient.request('/guides/staging/batches')
}

/**
 * Fetch a batch of guides by the file ID cdp-uploader gave its zip file.
 *
 * @param {string} fileId
 * @returns {Promise<{ok: boolean, status: number, data: any}>} - not ok with
 *   404 when the API has yet to be told of the zip file, or it has expired
 * @throws {GuidanceApiError} - When response is not ok and not a 404
 */
async function getGuideBatch (fileId) {
  return guidanceApiClient.request(_batchPath(fileId), {
    expected: [statusCodes.HTTP_STATUS_NOT_FOUND]
  })
}

/**
 * Start converting guides chosen from a batch. Safe to repeat: the API never
 * saves a guide twice.
 *
 * @param {string} fileId - The zip file's
 * @param {GuideConversion} conversion
 * @returns {Promise<{ok: boolean, status: number, data: any}>} - data is
 *   `{ batch, refused }`; not ok with 404 when there is no such batch, or 409
 *   when it is not ready
 * @throws {GuidanceApiError} - When response is not ok and not a 404 or 409
 */
async function convertGuideBatch (fileId, conversion) {
  return guidanceApiClient.request(`${_batchPath(fileId)}/conversions`, {
    method: 'POST',
    body: conversion,
    expected: [
      statusCodes.HTTP_STATUS_NOT_FOUND,
      statusCodes.HTTP_STATUS_CONFLICT
    ],
    timeout: CONVERSION_TIMEOUT_MS
  })
}

/**
 * @private
 */
function _batchPath (fileId) {
  return `/guides/staging/batches/${encodeURIComponent(fileId)}`
}

export {
  convertGuideBatch,
  getGuideBatch,
  listGuideBatches
}
