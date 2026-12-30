import { config } from '../../config/config.js'
import { MIME_TYPES } from '../../constants/mime-types.js'

import * as session from './session.js'
import { fileFailureOf, needsNewUpload } from './upload-guide/failure-messages.js'
import { problemCardsOf } from './upload-guide/problems/problem-cards.js'
import * as steps from './upload-guide/steps.js'

import { getStagedDocumentById } from '../../services/staged-documents.js'
import { SCAN_OUTCOMES, scanOutcomeOf } from '../../services/upload-scan.js'
import { getUploadStatus, initiateUpload } from '../../services/uploader.js'
import { ProgressTracker } from '../../services/progress-tracker.js'

/** @import { UploadStatusModel } from '../../services/uploader.js' */

/**
 * Result codes returned by guide upload and migration helpers
 *
 * @readonly
 * @enum {string}
 */
const RESULTS = {
  MIGRATION_STARTED: 'migrationStarted',
  NO_UPLOAD: 'noUpload',
  UPLOAD_AVAILABLE: 'uploadAvailable', // initiated - the upload form can still be used
  UPLOAD_PENDING: 'uploadPending', // file received, scan in progress
  UPLOAD_COMPLETE: 'uploadComplete', // scanned clean and delivered
  UPLOAD_FAILED: 'uploadFailed' // rejected, empty, or unknown to cdp-uploader
}

/**
 * @typedef {Object} UploadFailure
 * @property {string} statusId
 * @property {string} [message] - cdp-uploader's reason
 */

/**
 * @typedef {Object} UploadOutcome
 * @property {string} code - One of `RESULTS`
 * @property {string} [fileId] - Set once the file has scanned clean
 * @property {UploadFailure} [failure] - Set when the upload failed
 * @property {UploadStatusModel|null} [status] - Null when cdp-uploader does
 *   not know the upload
 */

const FAILED_STATUS_BY_SCAN = Object.freeze({
  [SCAN_OUTCOMES.MISSING]: steps.STATUS_IDS.UPLOADER_MISSING,
  [SCAN_OUTCOMES.NO_FILE]: steps.STATUS_IDS.UPLOADER_NO_FILE,
  [SCAN_OUTCOMES.REJECTED]: steps.STATUS_IDS.UPLOADER_REJECTED
})

const ALLOWED_MIME_TYPES = [
  MIME_TYPES.DOCX
]

/**
 * Upload progress steps mapped onto ProgressTracker.
 *
 * Steps only define pending/failed statuses; completion is handled by the
 * overall flow status. A check may return a `failure` naming a more specific
 * failed status and message.
 *
 * @type {Array<{id: string, pendingStatusId: string, failedStatusId: string, check: Function}>}
 */
const STEP_CHECKS = [
  {
    id: steps.STEP_IDS.SCANNING,
    pendingStatusId: steps.STATUS_IDS.UPLOADER_PENDING,
    failedStatusId: steps.STATUS_IDS.UPLOADER_FAILED,
    check: _checkScanningStatus
  },
  {
    id: steps.STEP_IDS.PARSE,
    pendingStatusId: steps.STATUS_IDS.PARSE_PENDING,
    failedStatusId: steps.STATUS_IDS.PARSE_FAILED,
    check: _checkParseStatus
  }
]

const STEP_CHECKS_BY_ID = Object.fromEntries(STEP_CHECKS.map((stepCheck) => [stepCheck.id, stepCheck]))

/**
 * StatusId reported once every step has completed.
 *
 * @type {string}
 */
const FINAL_STATUS_ID = steps.STATUS_IDS.UPLOADER_COMPLETE

/**
 * Single tracker instance for the guide upload domain. Holds only the static
 * step config, so it's safe to build once and reuse across every request —
 * no per-request state lives on the instance.
 */
const tracker = new ProgressTracker(STEP_CHECKS)

/**
 * Ensure a migration/upload flow is started for the provided session wrapper.
 *
 * Reuses an upload whose form has not been submitted yet, and reports one
 * that is in progress or complete.
 *
 * A fresh upload starts when there is none, and when the last one cannot be
 * used again, so the user can always get back to a form that works. That is
 * one that failed at cdp-uploader (rejected, empty, or no longer known), whose
 * form is spent: `failedStatusId` says how it failed, for the caller to say
 * so. And one whose file scanned clean but that the guidance API cannot
 * convert, which cdp-uploader goes on reporting as complete.
 *
 * @param {import('./session.js').GuideUpload} upload - The GuideUpload instance from session
 * @returns {Promise<{code: string, uploadId?: string, failedStatusId?: string}>}
 */
async function startMigration (upload) {
  const { code, failure } = await _existingOutcomeOf(upload)

  if (code !== RESULTS.NO_UPLOAD && code !== RESULTS.UPLOAD_FAILED) {
    return { code }
  }

  const uploadId = await _initiateGuideUpload()

  return {
    code: RESULTS.MIGRATION_STARTED,
    uploadId,
    failedStatusId: failure?.statusId
  }
}

/**
 * Where the session's upload has got to. The guidance API is asked first once
 * it has had the file, and cdp-uploader before then: only cdp-uploader can
 * give the file id the API knows it by.
 *
 * @private
 * @param {import('./session.js').GuideUpload} upload
 * @returns {Promise<UploadOutcome>}
 */
async function _existingOutcomeOf (upload) {
  if (!upload.hasUpload()) {
    return { code: RESULTS.NO_UPLOAD }
  }

  if (upload.wasStaged) {
    return _stagedOutcomeOf(upload, upload.fileId)
  }

  const outcome = _evaluateUploadStatus(await getUploadStatus(upload.activeUploadId))

  if (outcome.code !== RESULTS.UPLOAD_COMPLETE) {
    return outcome
  }

  return _stagedOutcomeOf(upload, outcome.fileId)
}

/**
 * @private
 * @param {import('./session.js').GuideUpload} upload
 * @param {string} fileId
 * @returns {Promise<UploadOutcome>}
 */
async function _stagedOutcomeOf (upload, fileId) {
  const isSpent = await _isFileSpent(upload, fileId)

  return { code: isSpent ? RESULTS.UPLOAD_FAILED : RESULTS.UPLOAD_COMPLETE }
}

/**
 * Whether the guidance API can never convert the upload's file: it failed the
 * parse, or a save in a way that would fail again, or has expired. An error
 * asking is none of these, so the upload is kept.
 *
 * @private
 * @param {import('./session.js').GuideUpload} upload
 * @param {string} fileId
 * @returns {Promise<boolean>}
 */
async function _isFileSpent (upload, fileId) {
  let stagedDocument

  try {
    stagedDocument = await getStagedDocumentById(fileId)
  } catch {
    return false
  }

  if (!stagedDocument) {
    // Expired if it was there before; else the API has yet to be told of it.
    return upload.wasStaged
  }

  if (stagedDocument.parsingStatus === 'failed') {
    return true
  }

  if (stagedDocument.savingStatus !== 'failed') {
    return false
  }

  return needsNewUpload(stagedDocument.saveErrorCode)
}

/**
 * Report where the session's active upload has got to with cdp-uploader.
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {Promise<UploadOutcome>}
 *   `status` is the cdp-uploader status just fetched, so callers can hand it
 *   to `getGuideUploadProgress` rather than fetching it twice.
 */
async function getUploadOutcome (request) {
  const upload = session.getGuideUpload(request)

  if (!upload?.hasUpload()) {
    return { code: RESULTS.NO_UPLOAD }
  }

  const status = await getUploadStatus(upload.activeUploadId)

  return { ..._evaluateUploadStatus(status), status }
}

/**
 * Get current progress for the session's active upload, checking downstream
 * systems as needed.
 *
 * Skips re-checks of steps already confirmed complete (cached in session) to
 * avoid unnecessary API calls.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {{status?: Object|null}} [options] - A cdp-uploader status already
 *   fetched for this upload, to save the scanning check fetching it again
 * @returns {Promise<{statusId: string, label: string, percentage: number, isComplete: boolean, isError: boolean, message: string|null, detail: string|null}>}
 */
async function getGuideUploadProgress (request, options = {}) {
  const upload = session.getGuideUpload(request)
  const completedStepIds = upload?.completedStepIds ?? []

  const context = {
    uploadId: upload?.activeUploadId ?? null,
    status: options.status,
    fileId: upload?.fileId ?? null,
    wasStaged: upload?.wasStaged ?? false
  }

  const trackerStatus = await tracker.getStatus(context, completedStepIds)

  _saveProgress(request, trackerStatus, {
    completedStepIds,
    wasStaged: context.wasStaged
  })

  const statusId = _resolveStatusId(trackerStatus)
  const stepState = steps.getStepState(statusId)

  return {
    statusId,
    label: stepState.label,
    percentage: stepState.percentage,
    isComplete: trackerStatus.isComplete,
    isError: trackerStatus.isError,
    message: trackerStatus.failure?.message ?? stepState.message ?? null,
    detail: trackerStatus.failure?.detail ?? stepState.detail ?? null
  }
}

/**
 * Save what a progress check newly found to the session.
 *
 * @private
 * @param {import('@hapi/hapi').Request} request
 * @param {{completedStepIds: string[], data: {fileId?: string, isStaged?: boolean}}} trackerStatus
 * @param {{completedStepIds: string[], wasStaged: boolean}} previous - What
 *   the session held before the check
 */
function _saveProgress (request, trackerStatus, previous) {
  const { completedStepIds, data } = trackerStatus

  if (completedStepIds.length !== previous.completedStepIds.length) {
    session.setGuideUploadCompletedSteps(request, completedStepIds)
  }

  if (data.fileId) {
    session.setGuideUploadFileId(request, data.fileId)
  }

  if (data.isStaged && !previous.wasStaged) {
    session.setGuideUploadStaged(request)
  }
}

/**
 * Resolve the namespaced statusId for a tracker result, using the declarative
 * STEP_CHECKS config rather than hardcoded conditionals per step.
 *
 * @private
 * @param {{stepId: string, isComplete: boolean, isError: boolean, failure?: {statusId?: string}}} trackerStatus
 * @returns {string}
 */
function _resolveStatusId (trackerStatus) {
  if (trackerStatus.isComplete) {
    return FINAL_STATUS_ID
  }

  const stepCheck = STEP_CHECKS_BY_ID[trackerStatus.stepId]

  if (!trackerStatus.isError) {
    return stepCheck.pendingStatusId
  }

  return trackerStatus.failure?.statusId ?? stepCheck.failedStatusId
}

/**
 * @private
 * Initiate a new guide upload via the CDP uploader and return the uploadId.
 *
 * @returns {Promise<string>} The initiated upload id
 */
async function _initiateGuideUpload () {
  const initiateRequest = {
    redirect: '/create-guidance/upload-guide/processing',
    s3Bucket: config.get('cdpUploader.sourceDocsBucket'),
    callback: `${config.get('guidanceApi.baseUrl')}/guides/staging/callback`,
    mimeTypes: ALLOWED_MIME_TYPES
  }

  const { uploadId } = await initiateUpload(initiateRequest)

  return uploadId
}

/**
 * @private
 * Classify a cdp-uploader status for this journey, where a missing upload or
 * an empty form is a failure.
 *
 * @param {UploadStatusModel|null} status
 * @returns {UploadOutcome}
 */
function _evaluateUploadStatus (status) {
  const outcome = scanOutcomeOf(status)
  const failedStatusId = FAILED_STATUS_BY_SCAN[outcome.code]

  if (failedStatusId) {
    return {
      code: RESULTS.UPLOAD_FAILED,
      failure: { statusId: failedStatusId, message: outcome.message }
    }
  }

  if (outcome.code === SCAN_OUTCOMES.CLEAN) {
    return { code: RESULTS.UPLOAD_COMPLETE, fileId: outcome.fileId }
  }

  if (outcome.code === SCAN_OUTCOMES.AWAITING_FILE) {
    return { code: RESULTS.UPLOAD_AVAILABLE }
  }

  return { code: RESULTS.UPLOAD_PENDING }
}

/**
 * Check scanning/virus-check status via uploader
 *
 * @private
 * @param {{uploadId: string|null, status?: Object|null}} context - The upload
 *   to check, and optionally its already-fetched cdp-uploader status (null
 *   meaning cdp-uploader returned 404, so not refetched)
 * @returns {Promise<{complete: boolean, error?: boolean, failure?: {statusId: string, message?: string}}>}
 */
async function _checkScanningStatus ({ uploadId, status: knownStatus }) {
  try {
    const status = knownStatus === undefined
      ? await getUploadStatus(uploadId)
      : knownStatus

    const { code, failure, fileId } = _evaluateUploadStatus(status)

    if (code === RESULTS.UPLOAD_COMPLETE) {
      return { complete: true, data: { fileId } }
    }

    if (code === RESULTS.UPLOAD_FAILED) {
      return { complete: false, error: true, failure }
    }

    return { complete: false }
  } catch {
    return { complete: false, error: true }
  }
}

/**
 * Check parse status via the guidance API.
 *
 * @private
 * @param {{fileId: string|null, wasStaged: boolean}} context - fileId
 *   captured from the scanning step, either just now (same poll) or from
 *   session (an earlier poll, since a completed step's check never runs again)
 * @returns {Promise<{complete: boolean, error?: boolean, failure?: {statusId: string, message?: string, detail?: string}, data?: {isStaged: boolean}}>}
 */
async function _checkParseStatus (context) {
  try {
    const stagedDocument = await getStagedDocumentById(context.fileId)

    if (!stagedDocument && context.wasStaged) {
      return { complete: false, error: true, failure: { statusId: steps.STATUS_IDS.UPLOADER_MISSING } }
    }

    if (!stagedDocument) {
      return { complete: false }
    }

    const data = { isStaged: true }

    if (
      stagedDocument.parsingStatus === 'pending' ||
      stagedDocument.parsingStatus === 'in_progress'
    ) {
      return { complete: false, data }
    }

    if (stagedDocument.parsingStatus === 'complete') {
      return { complete: true, data }
    }

    return { complete: false, error: true, failure: _parseFailureOf(stagedDocument), data }
  } catch {
    return { complete: false, error: true }
  }
}

/**
 * @private
 * @param {import('../../services/staged-documents.js').StagedDocumentStatusModel} stagedDocument
 * @returns {{statusId: string, message?: string, detail?: string}}
 */
function _parseFailureOf (stagedDocument) {
  const wording = fileFailureOf(stagedDocument.parsingErrorCode) ?? {}

  if (problemCardsOf(stagedDocument.parsingProblems).length) {
    return { statusId: steps.STATUS_IDS.PARSE_UNSUPPORTED, message: wording.message, detail: null }
  }

  return { statusId: steps.STATUS_IDS.PARSE_FAILED, ...wording }
}

export {
  RESULTS,
  getUploadOutcome,
  getGuideUploadProgress,
  startMigration
}
