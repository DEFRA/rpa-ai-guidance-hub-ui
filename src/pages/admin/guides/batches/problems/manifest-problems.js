import { UPLOAD_URL } from '../../urls.js'
import { CODES, problemMessageOf } from './problem-messages.js'

/** @import { BatchProblem } from '../../../../../services/guide-batches.js' */

const MANIFEST = 'manifest.json'

const FIELD_LABELS = Object.freeze({
  audience: 'Audience',
  defaults: 'Defaults',
  file: 'File',
  goal: 'Goal',
  guideId: 'Guide ID',
  guides: 'Guides',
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
  if (problems.every((problem) => problem.code === CODES.UNEXPECTED)) {
    return HEADINGS.unexpected
  }

  if (problems.every((problem) => problem.code === CODES.INVALID_ZIP)) {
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
    detail: _detailOf(problem.field),
    message: problemMessageOf(problem)
  }
}

/**
 * @private
 * @param {string|null} field
 * @returns {string|null}
 */
function _detailOf (field) {
  if (Object.hasOwn(FIELD_LABELS, field)) {
    return FIELD_LABELS[field]
  }

  return field
}

/**
 * The file a problem is in, or where in the manifest when the guide's file is
 * not known.
 *
 * @private
 * @param {BatchProblem} problem
 * @returns {string}
 */
function _fileOf (problem) {
  if (problem.message.startsWith('defaults: ')) {
    return 'Defaults in manifest.json'
  }

  if (problem.file && problem.file !== MANIFEST) {
    return problem.file
  }

  const [guide] = /^Guide \d+/.exec(problem.message) ?? []

  if (guide) {
    return `${guide} in manifest.json`
  }

  return problem.file ?? 'Zip file'
}

export {
  ManifestProblemsViewModel
}
