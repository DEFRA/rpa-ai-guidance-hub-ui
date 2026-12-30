import { statusCodes } from '../constants/status-codes.js'
import * as guideBatchesApi from '../infra/guidance-api/guide-batches.js'
import { toStatuses } from './staged-documents.js'

/** @import { Person } from '../infra/guidance-api/guide-batches.js' */

/**
 * The guide a batch's guide is a new version of.
 *
 * @typedef {Object} ReplacedGuide
 * @property {string} guideId
 * @property {string} versionId
 * @property {string|null} title
 * @property {string|null} versionNumber
 */

/**
 * A guide in a batch, with the parse and save statuses of a
 * `StagedDocumentStatusModel`. The statuses are null, and the problems empty,
 * until its document is staged, and once that has expired.
 *
 * @typedef {Object} BatchGuide
 * @property {string} fileId - Names the guide in its batch
 * @property {string} file - Its path in the zip file
 * @property {string|null} title
 * @property {string} versionNumber
 * @property {string} sourceLink
 * @property {Object} metadata
 * @property {string} action - 'new' | 'update' | 'already_held'
 * @property {ReplacedGuide|null} replaces - Null for a new guide
 * @property {string|null} guideId - The guide it was saved as, once it is live
 * @property {string|null} parsingStatus - 'pending' | 'in_progress' |
 *   'complete' | 'failed'
 * @property {string|null} parsingError - For logs, never for users
 * @property {string|null} parsingErrorCode
 * @property {Object[]} parsingProblems
 * @property {string|null} savingStatus - As `parsingStatus`; null until the
 *   guide reaches the save stage
 * @property {number|null} saveStepsCompleted
 * @property {number|null} saveStepsTotal - Null until the API knows
 * @property {string|null} saveError - For logs, never for users
 * @property {string|null} saveErrorCode
 * @property {Object[]} saveProblems
 */

/**
 * Something wrong with a zip file or its manifest.
 *
 * @typedef {Object} BatchProblem
 * @property {string} code
 * @property {string} message
 * @property {string|null} file
 * @property {string|null} field
 */

/**
 * Guides uploaded as one zip file.
 *
 * @typedef {Object} GuideBatch
 * @property {string} fileId - The zip file's
 * @property {string} status - 'processing' | 'ready' | 'failed'
 * @property {string} createdAt
 * @property {string} expiresAt
 * @property {BatchGuide[]} guides
 * @property {BatchProblem[]} problems
 */

/**
 * A batch as it is listed, without its guides.
 *
 * @typedef {Object} GuideBatchSummary
 * @property {string} fileId - The zip file's
 * @property {string} status - As a `GuideBatch` has it
 * @property {string} createdAt
 * @property {string} expiresAt
 * @property {number} guideCount
 * @property {number} problemCount
 */

/**
 * @typedef {Object} RefusedGuide
 * @property {string} fileId
 * @property {string} reason
 * @property {string} message
 */

/**
 * @typedef {Object} ConversionOptions
 * @property {string[]} fileIds - The chosen guides'
 * @property {Person} user - The signed-in user's profile
 */

/**
 * @typedef {Object} ConversionResult
 * @property {string} code - One of `RESULTS`
 * @property {GuideBatch} [batch] - Set unless it was not found or not ready
 * @property {RefusedGuide[]} [refused] - The API does not keep the reasons
 */

/**
 * @typedef {Object} ProgressCounts
 * @property {number} done
 * @property {number} total
 */

const RESULTS = Object.freeze({
  CONVERSION_STARTED: 'conversionStarted',
  NOTHING_STARTED: 'nothingStarted', // every guide chosen was refused
  BATCH_NOT_FOUND: 'batchNotFound', // expired, or never uploaded
  BATCH_NOT_READY: 'batchNotReady'
})

const CHECKED_STATUSES = new Set(['complete', 'failed'])

/**
 * The batches that have not expired, newest first, without their guides.
 *
 * @returns {Promise<GuideBatchSummary[]>}
 * @throws {GuidanceApiError}
 */
async function listBatches () {
  const res = await guideBatchesApi.listGuideBatches()

  return res.data.batches
}

/**
 * @param {string} fileId - The zip file's, from cdp-uploader
 * @returns {Promise<GuideBatch|null>} Null when the API has yet to be told of
 *   the zip file, or the batch has expired: it does not say which
 * @throws {GuidanceApiError}
 */
async function getBatch (fileId) {
  const res = await guideBatchesApi.getGuideBatch(fileId)

  if (res.status === statusCodes.HTTP_STATUS_NOT_FOUND) {
    return null
  }

  return _toBatch(res.data)
}

/**
 * Start converting guides chosen from a batch. Each goes live once its own
 * conversion finishes.
 *
 * @param {string} fileId - The zip file's
 * @param {ConversionOptions} options
 * @returns {Promise<ConversionResult>}
 * @throws {GuidanceApiError}
 */
async function convertGuides (fileId, options) {
  const { fileIds, user } = options

  const res = await guideBatchesApi.convertGuideBatch(fileId, {
    fileIds,
    convertedBy: { id: user.id, displayName: user.displayName }
  })

  if (res.status === statusCodes.HTTP_STATUS_NOT_FOUND) {
    return { code: RESULTS.BATCH_NOT_FOUND }
  }

  if (res.status === statusCodes.HTTP_STATUS_CONFLICT) {
    return { code: RESULTS.BATCH_NOT_READY }
  }

  const { batch, refused } = res.data
  const refusedIds = new Set(refused.map((guide) => guide.fileId))
  const isAnyStarted = fileIds.some((id) => !refusedIds.has(id))

  return {
    code: isAnyStarted ? RESULTS.CONVERSION_STARTED : RESULTS.NOTHING_STARTED,
    batch: _toBatch(batch),
    refused
  }
}

/**
 * How many of a batch's documents have been checked.
 *
 * @param {GuideBatch} batch
 * @returns {ProgressCounts}
 */
function checkingCountsOf (batch) {
  const checked = batch.guides.filter((guide) =>
    CHECKED_STATUSES.has(guide.parsingStatus)
  )

  return { done: checked.length, total: batch.guides.length }
}

/**
 * How many of the guides being converted have finished, live or failed.
 *
 * @param {GuideBatch} batch
 * @param {string[]} fileIds - The chosen guides', without those refused: a
 *   refused guide may never finish
 * @returns {ProgressCounts}
 */
function conversionCountsOf (batch, fileIds) {
  const chosen = batch.guides.filter((guide) => fileIds.includes(guide.fileId))

  return { done: chosen.filter(_isConverted).length, total: chosen.length }
}

/**
 * @private
 */
function _isConverted (guide) {
  if (guide.guideId) {
    return true
  }

  return guide.savingStatus === 'failed'
}

/**
 * @private
 */
function _toBatch (data) {
  return {
    fileId: data.fileId,
    status: data.status,
    createdAt: data.createdAt,
    expiresAt: data.expiresAt,
    guides: data.guides.map(_toGuide),
    problems: data.problems
  }
}

/**
 * @private
 */
function _toGuide (guide) {
  const { processing, ...details } = guide
  const statuses = processing ? toStatuses(processing) : _noStatuses()

  return { ...details, ...statuses }
}

/**
 * The statuses of a guide whose document is not staged.
 *
 * @private
 */
function _noStatuses () {
  return {
    parsingStatus: null,
    parsingError: null,
    parsingErrorCode: null,
    parsingProblems: [],
    savingStatus: null,
    saveStepsCompleted: null,
    saveStepsTotal: null,
    saveError: null,
    saveErrorCode: null,
    saveProblems: []
  }
}

export {
  RESULTS,
  checkingCountsOf,
  conversionCountsOf,
  convertGuides,
  getBatch,
  listBatches
}
