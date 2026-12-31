/** @import { BatchProblem } from '../../../../../services/guide-batches.js' */

const CODES = Object.freeze({
  INVALID_ZIP: 'invalid_zip',
  INVALID_MANIFEST: 'invalid_manifest',
  INVALID_DETAILS: 'invalid_details',
  FILE_MISSING: 'file_missing',
  FILE_UNREADABLE: 'file_unreadable',
  FILE_NOT_LISTED: 'file_not_listed',
  DUPLICATE_GUIDE: 'duplicate_guide',
  UNKNOWN_GUIDE: 'unknown_guide',
  UNSUPPORTED_DOCUMENT: 'unsupported_document',
  UNEXPECTED: 'unexpected'
})

const UNKNOWN_PROBLEM =
  'This could not be checked. Contact the support team to find out why'

const NOT_USED = 'Remove this detail, as the hub does not use it'
const NOT_A_DEFAULT = 'Enter this for each guide, not in the defaults'
const NOT_DETAILS = 'Must be a set of details in curly brackets'

/**
 * What to say of a manifest's detail that is left out, and of one that is
 * wrong in any other way. A list also has a name for its values.
 *
 * @typedef {Object} FieldMessages
 * @property {string} [missing]
 * @property {string} invalid
 * @property {string} [values]
 */

/** @type {Record<string, FieldMessages>} */
const FIELD_MESSAGES = Object.freeze({
  audience: {
    missing: 'Enter at least one audience',
    invalid: 'Must be a list of the hub’s audiences, with none repeated',
    values: 'audiences'
  },
  defaults: { invalid: NOT_DETAILS },
  file: {
    missing: 'Enter the file name of the document',
    invalid: 'Must be a file name of 400 characters or fewer'
  },
  goal: {
    missing: 'Enter what the guidance aims to achieve',
    invalid: 'Must be text of 200 characters or fewer'
  },
  guideId: { invalid: 'Must be the ID of a guide in the hub' },
  guides: { invalid: 'Must be a list of 1 to 100 guides' },
  guideTitle: {
    missing: 'Enter a guide title',
    invalid: 'Must be text of 200 characters or fewer'
  },
  owner: {
    missing: 'Enter an email address',
    invalid: 'Must be an email address'
  },
  requirements: {
    missing: 'Enter what users need to perform or understand',
    invalid: 'Must be text of 1,000 characters or fewer'
  },
  schemes: {
    missing: 'Enter at least one scheme',
    invalid: 'Must be a list of the hub’s schemes, with none repeated',
    values: 'schemes'
  },
  sha256: {
    invalid: 'The SHA-256 hash does not match the document. Correct sha256 in manifest.json, or remove it'
  },
  sourceLink: {
    missing: 'Enter a SharePoint link',
    invalid: 'Must be a SharePoint link to the Word document'
  },
  systems: {
    missing: 'Enter at least one system',
    invalid: 'Must be a list of the hub’s systems, with none repeated',
    values: 'systems'
  },
  versionNumber: {
    missing: 'Enter a version number',
    invalid: 'Must be 2 whole numbers with a full stop between them, for example 1.0'
  }
})

const DEFAULTS = 'defaults: '
const LOCATION = /^(?:Guide \d+|defaults): /
const MISSING = /^(?:Field required|must not be blank|(?:String|List) should have at least 1 )/
const NOT_ALLOWED = 'Extra inputs'
const NOT_IN_LIST = /^(.+?) is not one of: /s

/**
 * How to recognise one cause of a problem from the API's words, and what to
 * say instead. Names of files that the user gave can be kept.
 *
 * @typedef {Object} Cause
 * @property {RegExp} pattern
 * @property {(match: RegExpExecArray) => string} toMessage
 */

/**
 * What to say for a code that has more than one cause, in the order they are
 * tried.
 *
 * @type {Record<string, Cause[]>}
 */
const CAUSES = Object.freeze({
  [CODES.INVALID_ZIP]: [
    {
      pattern: /^In the zip file more than once: (.+)$/s,
      toMessage: ([, files]) => `The zip file has these files more than once: ${files}`
    },
    {
      pattern: /^The zip file has \d+ files, more than/,
      toMessage: () => 'The zip file must have 500 files or fewer'
    },
    {
      pattern: /^The zip file lists too many files/,
      toMessage: () => 'The zip file has too many files, or their names are too long'
    },
    {
      pattern: /^Larger than \d+MB: (.+)$/s,
      toMessage: ([, files]) => `Each file must be 100MB or smaller. These are larger: ${files}`
    },
    {
      pattern: /^The zip file unpacks to more than/,
      toMessage: () => 'The files in the zip file must be 1GB or smaller in total'
    },
    {
      pattern: /^The zip file is larger than/,
      toMessage: () => 'The zip file must be 1GB or smaller'
    }
  ],
  [CODES.INVALID_MANIFEST]: [
    {
      pattern: /is not valid JSON.* line (\d+)/s,
      toMessage: ([, line]) => `The file is not valid JSON. Check the commas, quotes and brackets near line ${line}`
    },
    {
      pattern: /is not valid JSON/,
      toMessage: () => 'The file is not valid JSON'
    },
    { pattern: /^Guide \d+ must be an object/, toMessage: () => NOT_DETAILS },
    {
      pattern: /^The zip file must have one manifest\.json, not 0/,
      toMessage: () => 'There is no manifest.json in the zip file'
    },
    {
      pattern: /^The zip file must have one manifest\.json/,
      toMessage: () => 'There is more than one manifest.json in the zip file'
    },
    {
      pattern: /^manifest\.json is larger than/,
      toMessage: () => 'manifest.json must be 5MB or smaller'
    },
    {
      pattern: /^manifest\.json cannot be read/,
      toMessage: () => 'manifest.json is damaged or has a password'
    },
    {
      pattern: /^Only the first/,
      toMessage: () => 'There are more problems than we can show. Fix these first'
    }
  ],
  [CODES.FILE_NOT_LISTED]: [
    {
      pattern: /^The document is outside the folder/,
      toMessage: () => 'Move the document into the folder that manifest.json is in'
    }
  ],
  [CODES.DUPLICATE_GUIDE]: [
    {
      pattern: /^Another batch is converting/,
      toMessage: () => 'This guide is being published from another upload. Upload the zip file again when that has finished'
    },
    {
      pattern: /^More than one guide has this document/,
      toMessage: () => 'The manifest lists this document more than once'
    }
  ]
})

/** What to say for a code when the cause is not known. */
const CODE_MESSAGES = Object.freeze({
  [CODES.INVALID_ZIP]: 'The file is not a zip file, or is damaged',
  [CODES.INVALID_MANIFEST]: 'manifest.json is not laid out as the hub needs it',
  [CODES.INVALID_DETAILS]: 'Check this guide’s details',
  [CODES.FILE_MISSING]: 'The document is not in the zip file',
  [CODES.FILE_UNREADABLE]: 'The document is damaged or has a password',
  [CODES.FILE_NOT_LISTED]: 'The document is not listed in manifest.json',
  [CODES.DUPLICATE_GUIDE]: 'Another document in the manifest is for the same guide',
  [CODES.UNKNOWN_GUIDE]: 'There is no guide with this ID in the hub',
  [CODES.UNSUPPORTED_DOCUMENT]: 'The document cannot be converted'
})

const DETAIL_CODES = new Set([CODES.INVALID_DETAILS, CODES.INVALID_MANIFEST])

/**
 * What the user is told of a problem with a zip file or its manifest. The
 * API's own message is for logs. It is only used to tell apart the causes that
 * share a code, and is never shown.
 *
 * @param {BatchProblem} problem
 * @returns {string}
 */
function problemMessageOf (problem) {
  const { code, field, message } = problem

  if (field && DETAIL_CODES.has(code)) {
    return _detailMessageOf(field, message)
  }

  for (const { pattern, toMessage } of CAUSES[code] ?? []) {
    const match = pattern.exec(message)

    if (match) {
      return toMessage(match)
    }
  }

  return CODE_MESSAGES[code] ?? UNKNOWN_PROBLEM
}

/**
 * @private
 * @param {string} field
 * @param {string} message - The API's
 * @returns {string}
 */
function _detailMessageOf (field, message) {
  const fieldMessages = Object.hasOwn(FIELD_MESSAGES, field)
    ? FIELD_MESSAGES[field]
    : null

  if (!fieldMessages) {
    return NOT_USED
  }

  const reason = message.replace(LOCATION, '')

  if (reason.startsWith(NOT_ALLOWED)) {
    return message.startsWith(DEFAULTS) ? NOT_A_DEFAULT : NOT_USED
  }

  if (MISSING.test(reason)) {
    return fieldMessages.missing ?? fieldMessages.invalid
  }

  const [, given] = NOT_IN_LIST.exec(reason) ?? []

  if (given && fieldMessages.values) {
    return _notInListMessageOf(given, fieldMessages.values)
  }

  return fieldMessages.invalid
}

/**
 * @private
 * @param {string} given - One value, or several with commas between them
 * @param {string} values - What the hub calls them
 * @returns {string}
 */
function _notInListMessageOf (given, values) {
  if (given.includes(', ')) {
    return `These are not the hub’s ${values}: ${given}`
  }

  return `‘${given}’ is not one of the hub’s ${values}`
}

export {
  CODES,
  problemMessageOf
}
