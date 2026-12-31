const UPLOAD_KEY = 'bulk-upload'
const SCANNED_KEY = 'bulk-upload-scanned'
const PUBLISHING_KEY = 'bulk-upload-publishing'
const ERROR_FLASH_KEY = 'bulkUploadError'

// How long the API has to pick up a scanned zip file.
const PICK_UP_LIMIT_MS = 2 * 60 * 1000

/** @import { Request } from '@hapi/hapi' */
/** @import { RefusedGuide } from '../../../services/guide-batches.js' */

/**
 * What an administrator asked to publish from a zip file. The API does not
 * keep the refusals.
 *
 * @typedef {Object} PublishingRecord
 * @property {string[]} chosen - The guides' file ids
 * @property {RefusedGuide[]} refused
 */

/**
 * @param {Request} request
 * @returns {string|null} The upload whose form was shown last
 */
function getUploadId (request) {
  return request.yar.get(UPLOAD_KEY)?.uploadId ?? null
}

/**
 * @param {Request} request
 * @param {string} uploadId
 * @returns {void}
 */
function setUploadId (request, uploadId) {
  request.yar.set(UPLOAD_KEY, { uploadId })
}

/**
 * Note when a zip file was first seen to be scanned.
 *
 * @param {Request} request
 * @param {string} fileId - The zip file's
 * @returns {void}
 */
function recordScanned (request, fileId) {
  const scanned = request.yar.get(SCANNED_KEY) ?? {}

  if (scanned[fileId]) {
    return
  }

  request.yar.set(SCANNED_KEY, { ...scanned, [fileId]: Date.now() })
}

/**
 * Whether the API may still be about to pick a zip file up. It answers the
 * same for one it has not picked up as for one that has expired.
 *
 * @param {Request} request
 * @param {string} fileId - The zip file's
 * @returns {boolean}
 */
function isAwaitingPickUp (request, fileId) {
  const scannedAt = request.yar.get(SCANNED_KEY)?.[fileId]

  if (!scannedAt) {
    return false
  }

  return Date.now() - scannedAt < PICK_UP_LIMIT_MS
}

/**
 * Keep what was wrong with a zip file for the upload form to show, once.
 *
 * @param {Request} request
 * @param {string} message
 * @returns {void}
 */
function flashUploadError (request, message) {
  request.yar.flash(ERROR_FLASH_KEY, message, true)
}

/**
 * @param {Request} request
 * @returns {string|null}
 */
function takeUploadError (request) {
  return [request.yar.flash(ERROR_FLASH_KEY)].flat().at(-1) ?? null
}

/**
 * @param {Request} request
 * @param {string} fileId - The zip file's
 * @returns {PublishingRecord}
 */
function getPublishingRecord (request, fileId) {
  const record = request.yar.get(PUBLISHING_KEY)?.[fileId]

  return record ?? { chosen: [], refused: [] }
}

/**
 * Add guides asked for to those before them. Asking for one again replaces
 * how it was refused.
 *
 * @param {Request} request
 * @param {string} fileId - The zip file's
 * @param {PublishingRecord} latest
 * @returns {void}
 */
function recordPublishing (request, fileId, latest) {
  const { chosen, refused } = getPublishingRecord(request, fileId)

  const stillRefused = refused.filter(
    (guide) => !latest.chosen.includes(guide.fileId)
  )

  request.yar.set(PUBLISHING_KEY, {
    ...request.yar.get(PUBLISHING_KEY),
    [fileId]: {
      chosen: [...new Set([...chosen, ...latest.chosen])],
      refused: [...stillRefused, ...latest.refused]
    }
  })
}

export {
  flashUploadError,
  getPublishingRecord,
  getUploadId,
  isAwaitingPickUp,
  recordPublishing,
  recordScanned,
  setUploadId,
  takeUploadError
}
