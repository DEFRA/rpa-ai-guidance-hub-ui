import { config } from '../config/config.js'
import { MIME_TYPES } from '../constants/mime-types.js'
import { checkingCountsOf, getBatch } from './guide-batches.js'
import { scanOutcomeOf } from './upload-scan.js'
import { getUploadStatus, initiateUpload } from './uploader.js'

/** @import { GuideBatch, ProgressCounts } from './guide-batches.js' */
/** @import { ScanOutcome } from './upload-scan.js' */

/**
 * Where the API has got to with importing a zip file of guides.
 *
 * @readonly
 * @enum {string}
 */
const IMPORT_OUTCOMES = Object.freeze({
  NOT_FOUND: 'notFound', // the API has yet to be told of it, or it has expired
  CHECKING: 'checking',
  READY: 'ready',
  FAILED: 'failed'
})

/**
 * @typedef {Object} ImportProgress
 * @property {string} code - One of `IMPORT_OUTCOMES`
 * @property {GuideBatch} [batch]
 * @property {ProgressCounts} [counts] - Documents checked. The total
 *   is 0 until the manifest has been read
 */

const OUTCOME_BY_STATUS = Object.freeze({
  processing: IMPORT_OUTCOMES.CHECKING,
  ready: IMPORT_OUTCOMES.READY,
  failed: IMPORT_OUTCOMES.FAILED
})

// cdp-uploader checks the type the browser sends, and Windows sends the second.
const ZIP_MIME_TYPES = [
  MIME_TYPES.ZIP,
  MIME_TYPES.ZIP_COMPRESSED
]

/**
 * Start an upload of one zip file of guides. The API makes the batch when
 * cdp-uploader calls it back.
 *
 * @param {string} redirect - Where the browser goes once the file is sent
 * @returns {Promise<string>} The upload id
 * @throws {CdpUploaderError}
 */
async function startBulkUpload (redirect) {
  const apiUrl = config.get('guidanceApi.baseUrl')

  const { uploadId } = await initiateUpload({
    redirect,
    s3Bucket: config.get('cdpUploader.sourceDocsBucket'),
    callback: `${apiUrl}/guides/staging/batches/callback`,
    mimeTypes: ZIP_MIME_TYPES,
    maxFileSize: config.get('cdpUploader.bulkMaxFileSize')
  })

  return uploadId
}

/**
 * How far the virus scan of a zip file has got.
 *
 * @param {string} uploadId
 * @returns {Promise<ScanOutcome>} A clean file's `fileId` is what its batch is
 *   known by
 * @throws {CdpUploaderError}
 */
async function getScanProgress (uploadId) {
  return scanOutcomeOf(await getUploadStatus(uploadId))
}

/**
 * How far the API has got with importing a scanned zip file.
 *
 * @param {string} fileId - The zip file's, from `getScanProgress`
 * @returns {Promise<ImportProgress>}
 * @throws {GuidanceApiError}
 */
async function getImportProgress (fileId) {
  const batch = await getBatch(fileId)

  if (!batch) {
    return { code: IMPORT_OUTCOMES.NOT_FOUND }
  }

  return {
    code: OUTCOME_BY_STATUS[batch.status],
    batch,
    counts: checkingCountsOf(batch)
  }
}

export {
  IMPORT_OUTCOMES,
  getImportProgress,
  getScanProgress,
  startBulkUpload
}
