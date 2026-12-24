const FAILURE_MESSAGES = Object.freeze({
  notWordDocument: 'The selected file is not a Word document',
  notWordDocumentDetail: 'Save it as a Word document (.docx), then upload it again.',
  damaged: 'This file cannot be opened',
  damagedDetail: 'It may be damaged. Open it in Word and save it again, then upload it again. If this keeps happening, contact the support team.',
  unsupported: 'Your guide could not be converted',
  unsupportedDetail: 'It has content that cannot be converted. Contact the support team to find out what needs changing.'
})

const NOT_WORD_DOCUMENT = {
  message: FAILURE_MESSAGES.notWordDocument,
  detail: FAILURE_MESSAGES.notWordDocumentDetail
}

const FILE_FAILURES = Object.freeze({
  not_a_zip: NOT_WORD_DOCUMENT,
  not_an_office_package: NOT_WORD_DOCUMENT,
  not_a_word_document: NOT_WORD_DOCUMENT,
  malformed_xml: {
    message: FAILURE_MESSAGES.damaged,
    detail: FAILURE_MESSAGES.damagedDetail
  },
  unsupported_content: {
    message: FAILURE_MESSAGES.unsupported,
    detail: FAILURE_MESSAGES.unsupportedDetail
  }
})

const SOURCE_MISSING = 'source_missing'

// Converting the same file again would fail again.
const UNFIXABLE_CODES = new Set([
  'source_refused',
  'misfiled_version',
  'overtaken_version',
  'content_missing',
  'index_refused'
])

/**
 * What the user is told about a file the API cannot read, by the API's code.
 *
 * @param {string|null} code
 * @returns {{message: string, detail: string}|null} Null if the code is not about the file
 */
function fileFailureOf (code) {
  return Object.hasOwn(FILE_FAILURES, code ?? '') ? FILE_FAILURES[code] : null
}

/**
 * Whether a failed save can only be put right with a new upload.
 *
 * @param {string|null} code - The API's code for the failure
 * @returns {boolean}
 */
function needsNewUpload (code) {
  if (code === SOURCE_MISSING) {
    return true
  }

  if (UNFIXABLE_CODES.has(code)) {
    return true
  }

  return fileFailureOf(code) !== null
}

export {
  FAILURE_MESSAGES,
  SOURCE_MISSING,
  UNFIXABLE_CODES,
  fileFailureOf,
  needsNewUpload
}
