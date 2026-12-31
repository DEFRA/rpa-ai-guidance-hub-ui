import { problemMessageOf } from '../../../../../../../src/pages/admin/guides/batches/problems/problem-messages.js'

const VERSION_FORMAT =
  'Must be 2 whole numbers with a full stop between them, for example 1.0'
const TOO_LONG = 'Must be text of 200 characters or fewer'

function messageOf (code, message, field = null) {
  return problemMessageOf({ code, message, field, file: null })
}

// The messages are the API's own (hub-api #120).
describe('problemMessageOf', () => {
  test.each([
    ['versionNumber', 'Field required', 'Enter a version number'],
    ['owner', 'Field required', 'Enter an email address'],
    ['systems', 'List should have at least 1 item after validation, not 0', 'Enter at least one system'],
    ['goal', 'String should have at least 1 character', 'Enter what the guidance aims to achieve'],
    ['guideTitle', 'must not be blank', 'Enter a guide title'],
    ['owner', 'must be an email address', 'Must be an email address'],
    ['versionNumber', 'must be two whole numbers with a full stop between them, for example 1.0', VERSION_FORMAT],
    ['versionNumber', 'Input should be a valid string', VERSION_FORMAT],
    ['guideTitle', 'Value should have at most 200 items after validation, not 300', TOO_LONG],
    ['goal', 'String should have at most 200 characters', TOO_LONG],
    ['sourceLink', 'Not a source link: not-sharepoint', 'Must be a SharePoint link to the Word document'],
    ['guideId', 'Input should be a valid UUID, invalid length: found 0', 'Must be the ID of a guide in the hub'],
    ['sha256', 'must be a SHA-256 hash, as 64 hexadecimal digits', 'The SHA-256 hash does not match the document. Correct sha256 in manifest.json, or remove it'],
    ['systems', 'Siti is not one of: CRM, SITI Agri', '‘Siti’ is not one of the hub’s systems'],
    ['systems', 'Siti, B is not one of: CRM, SITI Agri', 'These are not the hub’s systems: Siti, B'],
    ['audience', 'must not have the same value twice', 'Must be a list of the hub’s audiences, with none repeated'],
    ['colour', 'Extra inputs are not permitted', 'Remove this detail, as the hub does not use it'],
    ['constructor', 'Extra inputs are not permitted', 'Remove this detail, as the hub does not use it']
  ])('explains %s: %s', (field, message, expected) => {
    expect(messageOf('invalid_details', `Guide 1: ${message}`, field))
      .toBe(expected)
  })

  test('explains a changed document', () => {
    const message = 'The document has changed since the manifest was made'

    expect(messageOf('invalid_details', message, 'sha256'))
      .toBe('The SHA-256 hash does not match the document. Correct sha256 in manifest.json, or remove it')
  })

  test.each([
    ['owner', 'defaults: must be an email address', 'Must be an email address'],
    ['file', 'defaults: Extra inputs are not permitted', 'Enter this for each guide, not in the defaults'],
    ['guides', 'List should have at most 100 items after validation, not 101', 'Must be a list of 1 to 100 guides'],
    ['defaults', 'Input should be a valid dictionary', 'Must be a set of details in curly brackets'],
    [null, 'manifest.json is not valid JSON: Expecting value: line 4 column 2 (char 1)', 'The file is not valid JSON. Check the commas, quotes and brackets near line 4'],
    [null, 'manifest.json is not valid JSON: \'utf-8\' codec can\'t decode byte', 'The file is not valid JSON'],
    [null, 'Guide 1 must be an object', 'Must be a set of details in curly brackets'],
    [null, 'The zip file must have one manifest.json, not 0', 'There is no manifest.json in the zip file'],
    [null, 'The zip file must have one manifest.json, not 2', 'There is more than one manifest.json in the zip file'],
    [null, 'manifest.json is larger than 5MB', 'manifest.json must be 5MB or smaller'],
    [null, 'manifest.json cannot be read from the zip file', 'manifest.json is damaged or has a password'],
    [null, 'Only the first 1000 problems with the manifest are given', 'There are more problems than we can show. Fix these first']
  ])('explains the manifest\'s %s: %s', (field, message, expected) => {
    expect(messageOf('invalid_manifest', message, field)).toBe(expected)
  })

  test.each([
    ['invalid_zip', 'In the zip file more than once: A.docx', 'The zip file has these files more than once: A.docx'],
    ['invalid_zip', 'The zip file has 501 files, more than 500', 'The zip file must have 500 files or fewer'],
    ['invalid_zip', 'The zip file lists too many files, or their names are too long', 'The zip file has too many files, or their names are too long'],
    ['invalid_zip', 'Larger than 100MB: A.docx', 'Each file must be 100MB or smaller. These are larger: A.docx'],
    ['invalid_zip', 'The zip file unpacks to more than 1024MB', 'The files in the zip file must be 1GB or smaller in total'],
    ['invalid_zip', 'The zip file is larger than 1024MB', 'The zip file must be 1GB or smaller'],
    ['file_not_listed', 'The document is outside the folder that manifest.json is in', 'Move the document into the folder that manifest.json is in'],
    ['duplicate_guide', 'More than one guide has this document', 'The manifest lists this document more than once'],
    ['duplicate_guide', 'Another batch is converting a guide with this source link', 'This guide is being published from another upload. Upload the zip file again when that has finished']
  ])('explains %s: %s', (code, message, expected) => {
    expect(messageOf(code, message)).toBe(expected)
  })

  test.each([
    ['invalid_zip', 'The file is not a zip file, or is damaged'],
    ['invalid_manifest', 'manifest.json is not laid out as the hub needs it'],
    ['invalid_details', 'Check this guide’s details'],
    ['file_missing', 'The document is not in the zip file'],
    ['file_unreadable', 'The document is damaged or has a password'],
    ['file_not_listed', 'The document is not listed in manifest.json'],
    ['duplicate_guide', 'Another document in the manifest is for the same guide'],
    ['unknown_guide', 'There is no guide with this ID in the hub'],
    ['unsupported_document', 'The document cannot be converted'],
    ['unexpected', 'This could not be checked. Contact the support team to find out why'],
    ['a_new_code', 'This could not be checked. Contact the support team to find out why']
  ])('has its own words for %s', (code, expected) => {
    expect(messageOf(code, 'KeyError: raw')).toBe(expected)
  })

  test('has its own words for a new reason a detail is wrong', () => {
    expect(messageOf('invalid_details', 'Guide 1: raw', 'owner'))
      .toBe('Must be an email address')
  })
})
