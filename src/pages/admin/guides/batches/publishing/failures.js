import * as failureMessages from '../../../../create-guidance/upload-guide/failure-messages.js'

/** @import { BatchGuide } from '../../../../../services/guide-batches.js' */

const NOT_STARTED = 'not_started'
const OVERTAKEN = 'overtaken_version'

const PUBLISHING_MESSAGES = Object.freeze({
  guideChanged: 'Someone changed this guide in the hub after you uploaded the zip file',
  guideAdded: 'Someone added a guide with this SharePoint link to the hub after you uploaded the zip file',
  checkGuide: 'Check the guide in the hub, then upload it again',
  expired: 'The uploaded document has expired',
  uploadAgain: 'Upload it again',
  notStarted: 'Publishing could not be started',
  tryAgain: 'Try again now',
  notSaved: 'The guide could not be saved',
  tryAgainOrHelp: 'Try again now. If this keeps happening, contact the support team',
  notConverted: 'The document could not be converted',
  uploadAgainOrHelp: 'Upload it again. If this keeps happening, contact the support team'
})

/**
 * Why a guide was not published.
 *
 * @typedef {Object} PublishingFailure
 * @property {string} why
 * @property {string} whatToDo
 * @property {boolean} canRetry - Whether the same upload can be tried again
 */

const EXPIRED = Object.freeze({
  why: PUBLISHING_MESSAGES.expired,
  whatToDo: PUBLISHING_MESSAGES.uploadAgain,
  canRetry: false
})

const GUIDE_CHANGED = Object.freeze({
  why: PUBLISHING_MESSAGES.guideChanged,
  whatToDo: PUBLISHING_MESSAGES.checkGuide,
  canRetry: false
})

const NOT_STARTED_FAILURE = Object.freeze({
  why: PUBLISHING_MESSAGES.notStarted,
  whatToDo: PUBLISHING_MESSAGES.tryAgain,
  canRetry: true
})

const NOT_CONVERTED = Object.freeze({
  why: PUBLISHING_MESSAGES.notConverted,
  whatToDo: PUBLISHING_MESSAGES.uploadAgainOrHelp,
  canRetry: false
})

const NOT_SAVED = Object.freeze({
  why: PUBLISHING_MESSAGES.notSaved,
  whatToDo: PUBLISHING_MESSAGES.tryAgainOrHelp,
  canRetry: true
})

/**
 * @param {BatchGuide} guide
 * @param {string} reason - The API's, for not starting to publish it
 * @returns {PublishingFailure}
 */
function refusalOf (guide, reason) {
  if (reason === 'guide_changed') {
    return guide.replaces
      ? GUIDE_CHANGED
      : { ...GUIDE_CHANGED, why: PUBLISHING_MESSAGES.guideAdded }
  }

  if (reason === 'expired') {
    return EXPIRED
  }

  return reason === NOT_STARTED ? NOT_STARTED_FAILURE : NOT_CONVERTED
}

/**
 * @param {string|null} code - The API's, for a save that failed
 * @returns {PublishingFailure}
 */
function saveFailureOf (code) {
  if (code === NOT_STARTED) {
    return NOT_STARTED_FAILURE
  }

  if (code === OVERTAKEN) {
    return GUIDE_CHANGED
  }

  if (code === failureMessages.SOURCE_MISSING) {
    return EXPIRED
  }

  const fileFailure = failureMessages.fileFailureOf(code)

  if (fileFailure) {
    return {
      why: fileFailure.message,
      whatToDo: fileFailure.detail,
      canRetry: false
    }
  }

  return failureMessages.needsNewUpload(code) ? NOT_CONVERTED : NOT_SAVED
}

export {
  PUBLISHING_MESSAGES,
  refusalOf,
  saveFailureOf
}
