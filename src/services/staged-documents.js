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

// The API's stage for a file being saved as a document. A file reaches it
// only once its parse is complete, so the parse is complete at this stage.
const SAVE_STAGE = 'save'

/**
 * One thing the API found wrong with the file, and where in the guide.
 *
 * @typedef {Object} ProblemModel
 * @property {string} code - What is wrong, e.g. 'unsupported_picture'
 * @property {string} severity - 'error' | 'warning'
 * @property {Array<{sectionNumber: string, sectionHeading: string, count: number}>} locations -
 *   Each section once, with how many times the problem is in it
 * @property {Object<string, string|number>} details - What only this code
 *   has, e.g. a picture's `format` and `count`
 */

/**
 * Projected staged document status model exposed to application code.
 *
 * @typedef {Object} StagedDocumentStatusModel
 * @property {string} fileId
 * @property {string} parsingStatus - 'pending' | 'in_progress' | 'complete' |
 *   'failed'
 * @property {string|null} [parsingError] - For logs, never for users
 * @property {string|null} [parsingErrorCode] - Why the parse failed, e.g.
 *   'not_a_word_document' or 'unsupported_content'
 * @property {ProblemModel[]} parsingProblems - What the parse found wrong;
 *   empty unless it failed on content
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
 * @property {string|null} [saveErrorCode] - Why the save failed, e.g.
 *   'not_started' or 'unsupported_content'
 * @property {ProblemModel[]} saveProblems - As `parsingProblems`, for a save
 *   that failed on content
 */

/**
 * @param {Array<Object>|undefined} problems
 * @returns {ProblemModel[]}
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
 * Why a stage failed, or nulls and no problems for one that has not.
 *
 * @private
 * @param {{code: string, message: string, problems: Array<Object>}|null|undefined} error
 * @returns {{message: string|null, code: string|null, problems: ProblemModel[]}}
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
 * The parse's and the save's statuses, from the API's one `processing`
 * object, which holds only the stage the file is at: `parse`, then `save`.
 *
 * @private
 * @param {{stage: string, status: string, steps?: {completed: number, total: number|null}|null, error?: {code: string, message: string, problems: Array<Object>}|null}} processing
 * @returns {Object} The status fields of a `StagedDocumentStatusModel`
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
