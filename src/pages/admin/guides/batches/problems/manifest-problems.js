import { UPLOAD_URL } from '../../urls.js'

/** @import { BatchProblem } from '../../../../../services/guide-batches.js' */

const INVALID_DETAILS = 'invalid_details'
const INVALID_ZIP = 'invalid_zip'
const UNEXPECTED = 'unexpected'

const FIELD_LABELS = Object.freeze({
  audience: 'Audience',
  file: 'File',
  goal: 'Goal',
  guideId: 'Guide ID',
  guideTitle: 'Guide title',
  owner: 'Owner',
  requirements: 'Requirements',
  schemes: 'Schemes',
  sha256: 'SHA-256',
  sourceLink: 'SharePoint link',
  systems: 'Systems',
  versionNumber: 'Version number'
})

const HEADINGS = Object.freeze({
  manifest: 'There is a problem with the manifest',
  zipFile: 'There is a problem with the zip file',
  unexpected: 'Your upload could not be checked'
})

/**
 * @typedef {Object} ProblemRow
 * @property {string} file
 * @property {string|null} detail - The manifest's detail it is about
 * @property {string} message
 */

/**
 * View model for what is wrong with a zip file or its manifest.
 */
class ManifestProblemsViewModel {
  /**
   * @param {BatchProblem[]} problems
   */
  constructor (problems) {
    this.rows = problems.map(_rowOf)
    this.heading = _headingOf(problems)
    this.isUnexpected = this.heading === HEADINGS.unexpected
    this.uploadUrl = UPLOAD_URL
    this.pageTitle = `Error: ${this.heading}`
  }

  page = 'bulk upload problems'
}

/**
 * @private
 */
function _headingOf (problems) {
  if (problems.every((problem) => problem.code === UNEXPECTED)) {
    return HEADINGS.unexpected
  }

  if (problems.every((problem) => problem.code === INVALID_ZIP)) {
    return HEADINGS.zipFile
  }

  return HEADINGS.manifest
}

/**
 * @private
 * @param {BatchProblem} problem
 * @returns {ProblemRow}
 */
function _rowOf (problem) {
  return {
    file: _fileOf(problem),
    detail: FIELD_LABELS[problem.field] ?? problem.field,
    message: _messageOf(problem)
  }
}

/**
 * @private
 */
function _fileOf (problem) {
  if (problem.file) {
    return problem.file
  }

  return problem.code === INVALID_DETAILS ? 'manifest.json' : 'Zip file'
}

/**
 * The API's message, without the guide's number where its file names it.
 *
 * @private
 */
function _messageOf (problem) {
  if (!problem.file) {
    return problem.message
  }

  const message = problem.message.replace(/^Guide \d+: /, '')

  return `${message.charAt(0).toUpperCase()}${message.slice(1)}`
}

export {
  ManifestProblemsViewModel
}
