import { config } from '../../../../config/config.js'
import { IMPORT_OUTCOMES } from '../../../../services/bulk-upload.js'
import { SCAN_OUTCOMES } from '../../../../services/upload-scan.js'
import { problemsUrlOf } from '../urls.js'

/** @import { ImportProgress } from '../../../../services/bulk-upload.js' */
/** @import { ProgressCounts } from '../../../../services/guide-batches.js' */
/** @import { ScanOutcome } from '../../../../services/upload-scan.js' */

const PERCENT = 100
const SCANNING_PERCENT = 25
// The documents take the rest of the bar.
const MANIFEST_PERCENT = 50
// Parts of the way to a count, so that a large upload takes no longer to show.
const COUNT_STEPS = 4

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
 * @typedef {Object} ProgressStep
 * @property {number} percentage
 * @property {string} label
 */

/**
 * How far an upload has got, as the checking page shows it and polls for it.
 *
 * @typedef {Object} CheckingProgress
 * @property {number} percentage
 * @property {string} label
 * @property {ProgressStep[]} passed - What came before, for the page to show
 *   first if it was too quick to be seen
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
    return progressOf({
      percentage: SCANNING_PERCENT,
      label: CHECKING_MESSAGES.rejectedLabel,
      isError: true,
      message: fileError,
      uploadAgain: true
    })
  }

  return progressOf({
    percentage: SCANNING_PERCENT,
    label: CHECKING_MESSAGES.scanning
  })
}

/**
 * @param {string} fileId - The zip file's
 * @param {ImportProgress} progress - Of a zip file the API has picked up, or
 *   is about to
 * @returns {CheckingProgress}
 */
function importProgressOf (fileId, progress) {
  if (progress.code === IMPORT_OUTCOMES.READY) {
    return progressOf({
      percentage: PERCENT,
      label: CHECKING_MESSAGES.checked,
      passed: _stepsPassed(progress.counts),
      isComplete: true
    })
  }

  if (progress.code === IMPORT_OUTCOMES.FAILED) {
    return progressOf({
      percentage: PERCENT,
      label: CHECKING_MESSAGES.problemsLabel,
      passed: _stepsPassed(progress.counts),
      isError: true,
      message: CHECKING_MESSAGES.problems,
      problemsUrl: problemsUrlOf(fileId)
    })
  }

  if (!progress.counts?.total) {
    return progressOf(_manifestStep())
  }

  return progressOf({
    ..._documentsStep(progress.counts),
    passed: _stepsPassed(progress.counts)
  })
}

/**
 * @private
 * @param {ProgressCounts} counts
 * @returns {ProgressStep[]}
 */
function _stepsPassed (counts) {
  return [
    _manifestStep(),
    ...countsPassed(counts).map(_documentsStep)
  ]
}

/**
 * @private
 * @returns {ProgressStep}
 */
function _manifestStep () {
  return {
    percentage: MANIFEST_PERCENT,
    label: CHECKING_MESSAGES.readingManifest
  }
}

/**
 * @private
 * @param {ProgressCounts} counts
 * @returns {ProgressStep}
 */
function _documentsStep (counts) {
  const { done, total } = counts
  const documentsShare = (done / total) * (PERCENT - MANIFEST_PERCENT)

  return {
    percentage: Number((MANIFEST_PERCENT + documentsShare).toFixed(1)),
    label: `Checking documents: ${done} of ${total} done`
  }
}

/**
 * A few counts, evenly spread, up to the one given.
 *
 * @param {ProgressCounts} counts
 * @returns {ProgressCounts[]}
 */
function countsPassed (counts) {
  const { done, total } = counts

  const passed = new Set(
    Array.from(
      { length: COUNT_STEPS },
      (_, step) => Math.round(done * (step + 1) / COUNT_STEPS)
    )
  )

  return [...passed]
    .filter((count) => count > 0)
    .map((count) => ({ done: count, total }))
}

/**
 * @returns {CheckingProgress}
 */
function expiredProgress () {
  return progressOf({
    percentage: SCANNING_PERCENT,
    label: CHECKING_MESSAGES.expiredLabel,
    isError: true,
    message: CHECKING_MESSAGES.expired,
    detail: CHECKING_MESSAGES.expiredDetail,
    uploadAgain: true
  })
}

/**
 * @param {Partial<CheckingProgress>} options
 * @returns {CheckingProgress}
 */
function progressOf (options) {
  return {
    percentage: 0,
    passed: [],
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
  countsPassed,
  expiredProgress,
  fileErrorOf,
  importProgressOf,
  progressOf,
  scanProgressOf
}
