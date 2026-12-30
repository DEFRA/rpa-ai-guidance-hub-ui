import * as problemCards from '../../../../create-guidance/upload-guide/problems/problem-cards.js'
import { UPLOAD_URL } from '../../urls.js'

/** @import * as guideBatches from '../../../../../services/guide-batches.js' */

const NOT_WORD_CODES = new Set([
  'not_a_zip',
  'not_an_office_package',
  'not_a_word_document'
])

const KINDS = Object.freeze({
  PICTURES: 'pictures',
  DAMAGED: 'damaged',
  NOT_WORD: 'notWord',
  OTHER: 'other'
})

const HEADINGS = Object.freeze({
  [KINDS.PICTURES]: (count) =>
    `Some pictures need replacing in ${_documents(count)}`,
  [KINDS.DAMAGED]: (count) => `${_documents(count)} cannot be opened`,
  [KINDS.NOT_WORD]: (count) =>
    count === 1
      ? '1 file is not a Word document'
      : `${count} files are not Word documents`,
  [KINDS.OTHER]: (count) => `${_documents(count)} cannot be converted`
})

const FIXES = Object.freeze({
  [KINDS.DAMAGED]:
    'The file may be damaged. Open it in Word and save it again.',
  [KINDS.NOT_WORD]: 'Save it as a Word document (.docx).',
  [KINDS.OTHER]:
    'Contact the support team to find out what needs changing.'
})

/**
 * @typedef {Object} DocumentProblem
 * @property {string} kind - One of `KINDS`
 * @property {string} file
 * @property {string[]} places - Where its pictures are
 * @property {PictureFix|null} pictures - Only for pictures
 */

/**
 * @typedef {Object} PictureFix
 * @property {string} lookFor
 * @property {string} intro
 * @property {string[]} steps - Fixed copy, with Word's menu names in bold
 */

/**
 * @typedef {Object} DocumentProblemCard
 * @property {string} id
 * @property {string} heading
 * @property {DocumentProblem[]} documents
 * @property {PictureFix|null} pictures
 * @property {string|null} fix - How to fix it, unless it is pictures
 */

/**
 * View model for the documents of a batch that cannot be converted, with a
 * card for each kind of problem.
 */
class DocumentProblemsViewModel {
  /**
   * @param {guideBatches.GuideBatch} batch
   */
  constructor (batch) {
    const documents = batch.problems.map((problem) =>
      _documentProblemOf(problem, batch.guides)
    )

    this.cards = Object.values(KINDS)
      .map((kind) => _cardOf(kind, documents))
      .filter(Boolean)
    this.problemCount = documents.length
    this.documentCount = batch.guides.length
    this.uploadUrl = UPLOAD_URL
  }

  pageTitle = 'Error: Some documents need changing'
  page = 'bulk upload document problems'
}

/**
 * @private
 * @param {guideBatches.BatchProblem} problem
 * @param {guideBatches.BatchGuide[]} guides
 * @returns {DocumentProblem}
 */
function _documentProblemOf (problem, guides) {
  const { file } = problem
  const guide = guides.find((each) => each.file === file)
  const [pictureCard] = problemCards.problemCardsOf(
    guide?.parsingProblems ?? []
  )

  if (pictureCard) {
    const { lookFor, fix, places } = pictureCard
    const pictures = { lookFor, intro: fix.intro, steps: fix.steps }

    return { kind: KINDS.PICTURES, file, places, pictures }
  }

  const kind = _kindOf(guide?.parsingErrorCode)

  return { kind, file, places: [], pictures: null }
}

/**
 * @private
 */
function _kindOf (errorCode) {
  if (errorCode === 'malformed_xml') {
    return KINDS.DAMAGED
  }

  if (NOT_WORD_CODES.has(errorCode)) {
    return KINDS.NOT_WORD
  }

  return KINDS.OTHER
}

/**
 * @private
 * @returns {DocumentProblemCard|null}
 */
function _cardOf (kind, problems) {
  const documents = problems.filter((problem) => problem.kind === kind)

  if (!documents.length) {
    return null
  }

  return {
    id: `problem-${kind}`,
    heading: HEADINGS[kind](documents.length),
    documents,
    pictures: documents[0].pictures,
    fix: FIXES[kind] ?? null
  }
}

/**
 * @private
 */
function _documents (count) {
  return count === 1 ? '1 document' : `${count} documents`
}

export {
  DocumentProblemsViewModel
}
