import { config } from '../../config/config.js'
import { MIME_TYPES } from '../../constants/mime-types.js'

import * as session from './session.js'
import { fileFailureOf } from './upload-guide/failure-messages.js'
import { problemCardsOf } from './upload-guide/problems/problem-cards.js'
import * as steps from './upload-guide/steps.js'

import { getStagedDocumentById } from '../../services/staged-documents.js'
import { getUploadStatus, initiateUpload } from '../../services/uploader.js'
import { ProgressTracker } from '../../services/progress-tracker.js'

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
 * so. And one whose file scanned clean but was later found invalid by the
 * guidance API - cdp-uploader has no idea about that kind of failure, and
 * reports the file as complete forever, so it has to be checked separately or
 * a retry would just loop back to the same failed file. A transient
 * guidance-API lookup error (as opposed to a real validation failure) is not
 * treated as a failure here, so the existing upload is preserved rather than
 * abandoned in favour of a duplicate new one.
 *
 * @param {import('./session.js').GuideUpload} upload - The GuideUpload instance from session
 * @returns {Promise<{code: string, uploadId?: string, failedStatusId?: string}>}
 */
async function startMigration (upload) {
  let failedStatusId

  if (upload.hasUpload()) {
    const status = await getUploadStatus(upload.activeUploadId)
    const { code, fileId, failure } = _evaluateUploadStatus(status)

    if (code !== RESULTS.UPLOAD_FAILED && code !== RESULTS.UPLOAD_COMPLETE) {
      return { code }
    }

    if (code === RESULTS.UPLOAD_COMPLETE) {
      const parseCheck = await _checkParseStatus({ fileId })

      // Only a real validation failure (parsingStatus === 'failed') should
      // trigger a fresh upload. A transient guidance-API lookup error must not
      // abandon the existing upload - fall through and reuse it, letting a
      // later poll re-check the parse status.
      if (!parseCheck.error || !parseCheck.failed) {
        return { code }
      }
    }

    failedStatusId = failure?.statusId
  }

  const uploadId = await _initiateGuideUpload()

  return {
    code: RESULTS.MIGRATION_STARTED,
    uploadId,
    failedStatusId
  }
}

/**
 * Report where the session's active upload has got to with cdp-uploader.
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {Promise<{code: string, failure?: {statusId: string, message?: string}, status?: import('../../services/uploader.js').UploadStatusModel|null}>}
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
    fileId: upload?.fileId ?? null
  }

  const trackerStatus = await tracker.getStatus(context, completedStepIds)

  if (trackerStatus.completedStepIds.length !== completedStepIds.length) {
    session.setGuideUploadCompletedSteps(request, trackerStatus.completedStepIds)
  }

  if (trackerStatus.data.fileId) {
    session.setGuideUploadFileId(request, trackerStatus.data.fileId)
  }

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
 * Classify a cdp-uploader status for this journey, which expects exactly one
 * clean file.
 *
 * cdp-uploader marks an upload `ready` with no files when the form was
 * submitted empty, and forgets uploads after a while (404, projected as
 * null) - both are failures here, not successes.
 *
 * @param {import('../../services/uploader.js').UploadStatusModel|null} status
 * @returns {{code: string, failure?: {statusId: string, message?: string}}}
 */
function _evaluateUploadStatus (status) {
  if (!status) {
    return _failed(steps.STATUS_IDS.UPLOADER_MISSING)
  }

  if (status.uploadStatus === 'initiated') {
    return { code: RESULTS.UPLOAD_AVAILABLE }
  }

  if (!status.isReady) {
    return { code: RESULTS.UPLOAD_PENDING }
  }

  const [file] = status.files

  if (!file) {
    return _failed(steps.STATUS_IDS.UPLOADER_NO_FILE)
  }

  if (status.hasRejectedFiles) {
    return _failed(steps.STATUS_IDS.UPLOADER_REJECTED, file.error?.message)
  }

  return { code: RESULTS.UPLOAD_COMPLETE, fileId: file.fileId }
}

/**
 * @private
 * @param {string} statusId
 * @param {string} [message] - User-facing reason, when the source supplies one
 * @returns {{code: string, failure: {statusId: string, message?: string}}}
 */
function _failed (statusId, message) {
  return {
    code: RESULTS.UPLOAD_FAILED,
    failure: { statusId, message }
  }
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
 * @param {{fileId: string|null}} context - fileId captured from the
 *   scanning step, either just now (same poll) or from session (an earlier
 *   poll, since a completed step's check never runs again)
 * `failed` distinguishes a real validation failure (parsingStatus ===
 * 'failed') from a transient guidance-API lookup error (thrown/unreachable):
 * both set `error`, since either should surface as an error in progress
 * reporting, but only `failed` should be treated as reason to abandon the
 * existing upload and start a new one.
 *
 * A failure says why, by its `parsingErrorCode`: one with problems
 * this UI can describe is `parse:unsupported`, for the problems page to show.
 *
 * @returns {Promise<{complete: boolean, error?: boolean, failed?: boolean, failure?: {statusId: string, message?: string, detail?: string}}>}
 */
async function _checkParseStatus ({ fileId }) {
  try {
    const stagedDocument = await getStagedDocumentById(fileId)

    if (
      !stagedDocument ||
      stagedDocument.parsingStatus === 'pending' ||
      stagedDocument.parsingStatus === 'in_progress'
    ) {
      return { complete: false }
    }

    if (stagedDocument.parsingStatus === 'complete') {
      return { complete: true }
    }

    return { complete: false, error: true, failed: true, failure: _parseFailureOf(stagedDocument) }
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

  // The error links to the problems page, which says what to do.
  if (problemCardsOf(stagedDocument.parsingProblems).length) {
    return { statusId: steps.STATUS_IDS.PARSE_UNSUPPORTED, message: wording.message, detail: null }
  }

  // Content no card describes is still worded, but has no page to go to.
  return { statusId: steps.STATUS_IDS.PARSE_FAILED, ...wording }
}

export {
  RESULTS,
  getUploadOutcome,
  getGuideUploadProgress,
  startMigration
}
