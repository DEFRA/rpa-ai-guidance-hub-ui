import * as guideBatches from '../../../../../services/guide-batches.js'
import { getPublishingRecord } from '../../session.js'
import { refusalOf, saveFailureOf } from './failures.js'

/** @import { Request } from '@hapi/hapi' */
/** @import { BatchGuide } from '../../../../../services/guide-batches.js' */
/** @import { GuideBatch } from '../../../../../services/guide-batches.js' */
/** @import { ProgressCounts } from '../../../../../services/guide-batches.js' */
/** @import { PublishingRecord } from '../../session.js' */
/** @import { PublishingFailure } from './failures.js' */

/**
 * @typedef {Object} UnpublishedGuide
 * @property {BatchGuide} guide
 * @property {PublishingFailure} failure
 */

const UNFINISHED_STATUSES = Object.freeze(['pending', 'in_progress'])

/**
 * How far publishing guides from a zip file has got.
 *
 * @typedef {Object} Publishing
 * @property {ProgressCounts} counts - Of every guide asked for
 * @property {boolean} isFinished
 * @property {BatchGuide[]} published
 * @property {UnpublishedGuide[]} unpublished
 */

/**
 * @param {Request} request
 * @param {string} fileId - The zip file's
 * @returns {Promise<Publishing|null>} Null when it has expired
 * @throws {GuidanceApiError}
 */
async function getPublishing (request, fileId) {
  const batch = await guideBatches.getBatch(fileId)

  if (!batch) {
    return null
  }

  return publishingOf(batch, getPublishingRecord(request, fileId))
}

/**
 * The guides asked for are those the session has, and any the API has started
 * on, so that the page is right in another session too.
 *
 * @param {GuideBatch} batch
 * @param {PublishingRecord} record
 * @returns {Publishing}
 */
function publishingOf (batch, record) {
  const asked = batch.guides.filter((guide) => _isAskedFor(guide, record))
  const published = asked.filter((guide) => guide.guideId)

  const unpublished = asked
    .filter((guide) => !guide.guideId)
    .map((guide) => ({ guide, failure: _failureOf(guide, record) }))
    .filter(({ failure }) => failure)

  const done = published.length + unpublished.length

  return {
    counts: { done, total: asked.length },
    isFinished: done === asked.length,
    published,
    unpublished
  }
}

/**
 * @private
 */
function _isAskedFor (guide, record) {
  if (record.chosen.includes(guide.fileId)) {
    return true
  }

  return Boolean(guide.guideId ?? guide.savingStatus)
}

/**
 * @private
 * @returns {PublishingFailure|null} Null while it is still being published
 */
function _failureOf (guide, record) {
  // Another session may have started a guide that this one was refused.
  if (UNFINISHED_STATUSES.includes(guide.savingStatus)) {
    return null
  }

  if (guide.savingStatus === 'failed') {
    return saveFailureOf(guide.saveErrorCode)
  }

  const refusal = record.refused.find(({ fileId }) => fileId === guide.fileId)

  if (refusal) {
    return refusalOf(guide, refusal.reason)
  }

  return null
}

export {
  getPublishing,
  publishingOf
}
