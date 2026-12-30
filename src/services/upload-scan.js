/** @import { UploadStatusModel } from './uploader.js' */

/**
 * Where an upload of one file has got to with cdp-uploader.
 *
 * @readonly
 * @enum {string}
 */
const SCAN_OUTCOMES = Object.freeze({
  MISSING: 'missing', // cdp-uploader does not know the upload, or forgot it
  AWAITING_FILE: 'awaitingFile', // the upload form can still be used
  SCANNING: 'scanning',
  NO_FILE: 'noFile', // the form was sent empty
  REJECTED: 'rejected',
  CLEAN: 'clean' // scanned and delivered
})

/**
 * @typedef {Object} ScanOutcome
 * @property {string} code - One of `SCAN_OUTCOMES`
 * @property {string} [fileId] - Set for a clean file
 * @property {string} [message] - cdp-uploader's reason for rejecting a file
 * @property {string} [errorCode] - cdp-uploader's code for that reason
 */

/**
 * Classify the cdp-uploader status of an upload that takes exactly one file.
 *
 * @param {UploadStatusModel|null} status
 * @returns {ScanOutcome}
 */
function scanOutcomeOf (status) {
  if (!status) {
    return { code: SCAN_OUTCOMES.MISSING }
  }

  if (status.uploadStatus === 'initiated') {
    return { code: SCAN_OUTCOMES.AWAITING_FILE }
  }

  if (!status.isReady) {
    return { code: SCAN_OUTCOMES.SCANNING }
  }

  const [file] = status.files

  if (!file) {
    return { code: SCAN_OUTCOMES.NO_FILE }
  }

  if (status.hasRejectedFiles) {
    return {
      code: SCAN_OUTCOMES.REJECTED,
      message: file.error?.message,
      errorCode: file.error?.code
    }
  }

  return { code: SCAN_OUTCOMES.CLEAN, fileId: file.fileId }
}

export {
  SCAN_OUTCOMES,
  scanOutcomeOf
}
