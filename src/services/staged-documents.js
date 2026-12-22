import { statusCodes } from '../constants/status-codes.js'
import * as stagedDocumentsApi from '../infra/guidance-api/staged-documents.js'

const OPTIONAL_FIELDS = [
  'title',
  'version',
  'lastModified',
  'documentIdLink',
  'documentId',
  'promotedAt'
]

const SAVE_STAGE = 'save'

/**
 * Projected staged document status model exposed to application code.
 *
 * @typedef {Object} StagedDocumentStatusModel
 * @property {string} fileId
 * @property {string} parsingStatus - 'pending' | 'in_progress' | 'complete' |
 *   'failed'
 * @property {string|null} [parsingError] - For logs, never for users
 * @property {string|null} [parsingErrorCode]
 * @property {Object[]} parsingProblems
 * @property {string|null} [title]
 * @property {string|null} [version]
 * @property {string|null} [lastModified]
 * @property {string|null} [documentIdLink] - The file's link by its
 *   SharePoint Document ID, if it has one
 * @property {string|null} [documentId] - The document this file was converted
 *   into, once its ids are reserved
 * @property {string|null} [promotedAt] - When that conversion was committed;
 *   null until it has finished
 * @property {string|null} [savingStatus] - 'pending' | 'in_progress' |
 *   'complete' | 'failed'; null until the file reaches the save stage
 * @property {number|null} [saveStepsCompleted] - Parts of the document saved
 * @property {number|null} [saveStepsTotal] - Parts to save: one per picture,
 *   and one for the content; null until the API knows
 * @property {string|null} [saveError] - Why the save failed, for logs
 * @property {string|null} [saveErrorCode]
 * @property {Object[]} saveProblems
 */

/**
 * @param {Array<Object>|undefined} problems
 * @returns {Object[]}
 */
function _toProblems (problems) {
  return (problems ?? []).map((problem) => ({
    code: problem.code,
    severity: problem.severity,
    locations: (problem.locations ?? []).map((location) => ({
      sectionNumber: location.sectionNumber,
      sectionHeading: location.sectionHeading,
      count: location.count ?? 1
    })),
    details: problem.details ?? {}
  }))
}

/**
 * Get the parse status of a staged document for a file by its
 * cdp-uploader file ID.
 *
 * @param {string} fileId
 * @returns {Promise<StagedDocumentStatusModel|null>} Shaped status, or null if
 *   no staged document has been claimed yet for this file ID
 * @throws {GuidanceApiError} - If the infra layer reports a non-404 failure
 */
async function getStagedDocumentById (fileId) {
  const res = await stagedDocumentsApi.getStagedDocument(fileId)

  if (res.status === statusCodes.HTTP_STATUS_NOT_FOUND) {
    return null
  }

  return {
    fileId: res.data.fileId,
    ...Object.fromEntries(OPTIONAL_FIELDS.map((field) => [field, res.data[field] ?? null])),
    ..._toStatuses(res.data.processing)
  }
}

/**
 * @private
 * @param {{code: string, message: string, problems: Array<Object>}|null|undefined} error
 * @returns {{message: string|null, code: string|null, problems: Object[]}}
 */
function _toFailure (error) {
  if (!error) {
    return { message: null, code: null, problems: [] }
  }

  return {
    message: error.message,
    code: error.code,
    problems: _toProblems(error.problems)
  }
}

/**
 * Split the API's `processing` object into parse and save statuses.
 *
 * @private
 * @param {Object} processing
 * @returns {Object}
 */
function _toStatuses (processing) {
  const saving = processing.stage === SAVE_STAGE
  const parseFailure = _toFailure(saving ? null : processing.error)
  const saveFailure = _toFailure(saving ? processing.error : null)

  return {
    parsingStatus: saving ? 'complete' : processing.status,
    parsingError: parseFailure.message,
    parsingErrorCode: parseFailure.code,
    parsingProblems: parseFailure.problems,
    savingStatus: saving ? processing.status : null,
    saveStepsCompleted: processing.steps?.completed ?? null,
    saveStepsTotal: processing.steps?.total ?? null,
    saveError: saveFailure.message,
    saveErrorCode: saveFailure.code,
    saveProblems: saveFailure.problems
  }
}

export {
  getStagedDocumentById
}
