import { config } from '../../../../config/config.js'
import { IMPORT_OUTCOMES } from '../../../../services/bulk-upload.js'
import { SCAN_OUTCOMES } from '../../../../services/upload-scan.js'
import { problemsUrlOf } from '../urls.js'

/** @import { ImportProgress } from '../../../../services/bulk-upload.js' */
/** @import { ScanOutcome } from '../../../../services/upload-scan.js' */

const PERCENT = 100

const CHECKING_MESSAGES = Object.freeze({
  scanning: 'Scanning for viruses',
  readingManifest: 'Checking the manifest',
  checked: 'All documents checked',
  problems: 'There are problems with this upload',
  problemsLabel: 'Problems found',
  rejectedLabel: 'File rejected',
  notUploaded: 'The selected file could not be uploaded. Try again.',
  noFile: 'Select a zip file to upload',
  wrongType: 'The selected file must be a .zip file',
  virus: 'The selected file contains a virus',
  empty: 'The selected file is empty',
  tooLarge: (megabytes) => `The selected file must be ${megabytes}MB or smaller`,
  expired: 'We cannot find this upload',
  expiredDetail: 'It may have expired. Upload the zip file again.',
  expiredLabel: 'Upload not found'
})

const BYTES_IN_A_MEGABYTE = 1000000

// By cdp-uploader's code. Its own words are never shown.
const FILE_ERRORS = Object.freeze({
  FILE_INVALID_TYPE: CHECKING_MESSAGES.wrongType,
  FILE_VIRUS: CHECKING_MESSAGES.virus,
  FILE_EMPTY: CHECKING_MESSAGES.empty
})

const FILE_TOO_LARGE = 'FILE_TOO_LARGE'

/**
 * How far an upload has got, as the checking page shows it and polls for it.
 *
 * @typedef {Object} CheckingProgress
 * @property {number} percentage
 * @property {string} label
 * @property {boolean} isComplete
 * @property {boolean} isError
 * @property {string|null} message - What went wrong
 * @property {string|null} detail - What to do about it
 * @property {string|null} problemsUrl
 * @property {boolean} uploadAgain - Whether to offer a new upload
 */

/**
 * @param {ScanOutcome} scan
 * @returns {string|null} What was wrong with the file sent, if anything
 */
function fileErrorOf (scan) {
  if (scan.code === SCAN_OUTCOMES.NO_FILE) {
    return CHECKING_MESSAGES.noFile
  }

  if (scan.code !== SCAN_OUTCOMES.REJECTED) {
    return null
  }

  if (scan.errorCode === FILE_TOO_LARGE) {
    return _tooLargeMessage()
  }

  return FILE_ERRORS[scan.errorCode] ?? CHECKING_MESSAGES.notUploaded
}

/**
 * @private
 * @returns {string}
 */
function _tooLargeMessage () {
  const maxBytes = config.get('cdpUploader.bulkMaxFileSize')

  return CHECKING_MESSAGES.tooLarge(Math.floor(maxBytes / BYTES_IN_A_MEGABYTE))
}

/**
 * @param {ScanOutcome} scan - Of a file that is not clean
 * @returns {CheckingProgress}
 */
function scanProgressOf (scan) {
  if (scan.code === SCAN_OUTCOMES.MISSING) {
    return expiredProgress()
  }

  const fileError = fileErrorOf(scan)

  if (fileError) {
    return _progress({
      label: CHECKING_MESSAGES.rejectedLabel,
      isError: true,
      message: fileError,
      uploadAgain: true
    })
  }

  return _progress({ label: CHECKING_MESSAGES.scanning })
}

/**
 * @param {string} fileId - The zip file's
 * @param {ImportProgress} progress - Of a zip file the API has picked up, or
 *   is about to
 * @returns {CheckingProgress}
 */
function importProgressOf (fileId, progress) {
  if (progress.code === IMPORT_OUTCOMES.READY) {
    return _progress({
      percentage: PERCENT,
      label: CHECKING_MESSAGES.checked,
      isComplete: true
    })
  }

  if (progress.code === IMPORT_OUTCOMES.FAILED) {
    return _progress({
      percentage: PERCENT,
      label: CHECKING_MESSAGES.problemsLabel,
      isError: true,
      message: CHECKING_MESSAGES.problems,
      problemsUrl: problemsUrlOf(fileId)
    })
  }

  if (!progress.counts?.total) {
    return _progress({ label: CHECKING_MESSAGES.readingManifest })
  }

  const { done, total } = progress.counts

  return _progress({
    percentage: Math.floor((done / total) * PERCENT),
    label: `Checking documents: ${done} of ${total} done`
  })
}

/**
 * @returns {CheckingProgress}
 */
function expiredProgress () {
  return _progress({
    label: CHECKING_MESSAGES.expiredLabel,
    isError: true,
    message: CHECKING_MESSAGES.expired,
    detail: CHECKING_MESSAGES.expiredDetail,
    uploadAgain: true
  })
}

/**
 * @private
 */
function _progress (options) {
  return {
    percentage: 0,
    isComplete: false,
    isError: false,
    message: null,
    detail: null,
    problemsUrl: null,
    uploadAgain: false,
    ...options
  }
}

export {
  CHECKING_MESSAGES,
  expiredProgress,
  fileErrorOf,
  importProgressOf,
  scanProgressOf
}
