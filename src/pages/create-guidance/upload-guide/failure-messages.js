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

/**
 * What the user is told about a file the API cannot read, by the API's code.
 *
 * @param {string|null} code
 * @returns {{message: string, detail: string}|null} Null if the code is not about the file
 */
function fileFailureOf (code) {
  return Object.hasOwn(FILE_FAILURES, code ?? '') ? FILE_FAILURES[code] : null
}

export {
  FAILURE_MESSAGES,
  fileFailureOf
}
