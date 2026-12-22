/**
 * What the user is told when the guidance API cannot read a file, named once,
 * so that one test holds their words and the rest name them. Each `…Detail`
 * says what to do about the one before it.
 */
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

/**
 * The API's codes for a file it cannot read, which its parse and its save
 * share, each with what the user is told.
 */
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

/**
 * What the user is told about a file the API cannot read, by the API's code.
 *
 * @param {string|null} code - `parsingErrorCode` or `saveErrorCode`
 * @returns {{message: string, detail: string}|null} Null for a code that is
 *   not about the file, or one this UI does not know, for the caller to say
 *   what it says of any failure
 */
function fileFailureOf (code) {
  return Object.hasOwn(FILE_FAILURES, code ?? '') ? FILE_FAILURES[code] : null
}

export {
  FAILURE_MESSAGES,
  fileFailureOf
}
