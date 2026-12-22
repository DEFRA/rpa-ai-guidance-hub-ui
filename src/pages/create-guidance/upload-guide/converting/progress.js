import { getStagedDocumentById } from '../../../../services/staged-documents.js'
import { fileFailureOf } from '../failure-messages.js'
import { problemCardsOf } from '../problems/problem-cards.js'

const PERCENT = 100
const PROBLEMS_URL = '/create-guidance/upload-guide/problems'

/**
 * What the converting page says when saving the document cannot go on, named
 * once, so that one test holds their words and the rest name them. Each
 * `…Detail` says what to do about the one before it.
 */
const CONVERSION_MESSAGES = Object.freeze({
  failed: 'The document could not be converted',
  failedDetail: 'Go back to check your answers and select Convert document again. If this keeps happening, contact the support team',
  expired: 'The uploaded document has expired',
  expiredDetail: 'Start over and upload it again',
  notConverted: 'The document could not be converted',
  notConvertedDetail: 'Go back to check your answers, then start over and upload it again. If this keeps happening, contact the support team'
})

const FAILED = { message: CONVERSION_MESSAGES.failed, detail: CONVERSION_MESSAGES.failedDetail }

const EXPIRED = { message: CONVERSION_MESSAGES.expired, detail: CONVERSION_MESSAGES.expiredDetail }

const NOT_CONVERTED = { message: CONVERSION_MESSAGES.notConverted, detail: CONVERSION_MESSAGES.notConvertedDetail }

// The API's codes for a save that would fail again however often it is tried.
// Any other code, none, or one this UI does not know, may work next time.
const UNFIXABLE_CODES = new Set([
  'source_refused',
  'misfiled_version',
  'overtaken_version',
  'content_missing',
  'index_refused'
])

/**
 * How far saving the converted document has got, as the converting page
 * shows it. The API saves it in steps - one per picture, then the content -
 * and the staging record of the file counts them.
 *
 * @param {string} fileId
 * @returns {Promise<{percentage: number, label: string, isComplete: boolean,
 *   isError: boolean, message: string|null, detail: string|null,
 *   problemsUrl: string|null, guideId: string|null}>}
 *   `guideId` is the guide a complete save made; `problemsUrl` the page that
 *   says what stopped it, when there is one, for the page to link to
 */
async function getConversionProgress (fileId) {
  const stagedDocument = await getStagedDocumentById(fileId)

  if (!stagedDocument) {
    return _progress({ percentage: 0, label: 'Upload expired', isError: true, ...EXPIRED })
  }

  const { savingStatus, saveStepsCompleted, saveStepsTotal } = stagedDocument
  const percentage = _percentage(saveStepsCompleted, saveStepsTotal)

  if (savingStatus === 'complete') {
    return _progress({
      percentage: PERCENT,
      label: 'Document converted',
      isComplete: true,
      guideId: stagedDocument.documentId
    })
  }

  if (savingStatus === 'failed') {
    return _progress({ percentage, label: 'Conversion failed', isError: true, ..._saveFailureOf(stagedDocument) })
  }

  if (!saveStepsTotal) {
    return _progress({ percentage: 0, label: 'Starting to convert the document' })
  }

  return _progress({
    percentage,
    label: `Saving the document: ${saveStepsCompleted} of ${saveStepsTotal} parts saved`
  })
}

/**
 * @private
 * @param {number|null} completed
 * @param {number|null} total
 * @returns {number}
 */
function _percentage (completed, total) {
  return total ? Math.floor(((completed ?? 0) / total) * PERCENT) : 0
}

/**
 * @private
 * What the page says of a failed save, by its `saveErrorCode`.
 *
 * @param {import('../../../../services/staged-documents.js').StagedDocumentStatusModel} stagedDocument
 * @returns {{message: string, detail: string|null, problemsUrl?: string}}
 */
function _saveFailureOf (stagedDocument) {
  const code = stagedDocument.saveErrorCode

  if (code === 'source_missing') {
    return EXPIRED
  }

  const fileFailure = fileFailureOf(code)

  if (fileFailure && problemCardsOf(stagedDocument.saveProblems).length) {
    return { message: fileFailure.message, detail: null, problemsUrl: PROBLEMS_URL }
  }

  if (fileFailure) {
    return fileFailure
  }

  if (UNFIXABLE_CODES.has(code)) {
    return NOT_CONVERTED
  }

  return FAILED
}

/**
 * @private
 */
function _progress (options) {
  return {
    percentage: options.percentage,
    label: options.label,
    isComplete: options.isComplete ?? false,
    isError: options.isError ?? false,
    message: options.message ?? null,
    detail: options.detail ?? null,
    problemsUrl: options.problemsUrl ?? null,
    guideId: options.guideId ?? null
  }
}

export {
  CONVERSION_MESSAGES,
  getConversionProgress
}
