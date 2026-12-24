import { fileFailureOf, needsNewUpload } from '../../../../../src/pages/create-guidance/upload-guide/failure-messages.js'
import { FAILURE_MESSAGES } from '../../../../fixtures/messages.js'

describe('fileFailureOf', () => {
  test.each([
    'not_a_zip',
    'not_an_office_package',
    'not_a_word_document'
  ])('says %s is not a Word document', (code) => {
    expect(fileFailureOf(code)).toEqual({
      message: FAILURE_MESSAGES.notWordDocument,
      detail: FAILURE_MESSAGES.notWordDocumentDetail
    })
  })

  test('says malformed_xml may be damaged', () => {
    expect(fileFailureOf('malformed_xml')).toEqual({
      message: FAILURE_MESSAGES.damaged,
      detail: FAILURE_MESSAGES.damagedDetail
    })
  })

  test('says unsupported_content could not be converted', () => {
    expect(fileFailureOf('unsupported_content')).toEqual({
      message: FAILURE_MESSAGES.unsupported,
      detail: FAILURE_MESSAGES.unsupportedDetail
    })
  })

  test.each([
    null,
    'overtaken_version',
    'something_new',
    'toString'
  ])('has nothing for %s', (code) => {
    expect(fileFailureOf(code)).toBeNull()
  })
})

describe('needsNewUpload', () => {
  test.each([
    'source_missing',
    'overtaken_version',
    'unsupported_content',
    'malformed_xml'
  ])('is true for %s', (code) => {
    expect(needsNewUpload(code)).toBe(true)
  })

  test.each([
    null,
    'not_started',
    'unexpected',
    'something_new'
  ])('is false for %s', (code) => {
    expect(needsNewUpload(code)).toBe(false)
  })
})
