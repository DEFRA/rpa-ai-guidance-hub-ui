/**
 * Shared identifiers for the guide-upload processing flow.
 *
 * @readonly
 * @enum {string}
 */
const STEP_IDS = {
  SCANNING: 'scanning',
  PARSE: 'parse'
}

/**
 * Status ID convention: prefix with the downstream system it comes from,
 * e.g. `uploader:pending`, `conversion:processing`, to avoid collisions and
 * make it obvious which system a state belongs to.
 *
 * @readonly
 * @enum {string}
 */
const STATUS_IDS = {
  UPLOADER_PENDING: 'uploader:pending',
  UPLOADER_COMPLETE: 'uploader:complete',
  UPLOADER_FAILED: 'uploader:failed',
  UPLOADER_REJECTED: 'uploader:rejected',
  UPLOADER_NO_FILE: 'uploader:no-file',
  UPLOADER_MISSING: 'uploader:missing',
  PARSE_STARTED: 'parse:started',
  PARSE_PENDING: 'parse:in-progress',
  PARSE_COMPLETE: 'parse:complete',
  PARSE_FAILED: 'parse:failed',
  PARSE_UNSUPPORTED: 'parse:unsupported'
}

const PARSING_DOCUMENT_LABEL = 'Parsing document'

/**
 * Ordered list of all processing steps for guide uploads.
 *
 * @type {Array<{id: string, label: string}>}
 */
const STEPS = [
  { id: STEP_IDS.SCANNING, label: 'Scanning for viruses' },
  { id: STEP_IDS.PARSE, label: PARSING_DOCUMENT_LABEL }
]

/**
 * What the upload says when it fails, named once, so that one test holds their
 * words and the rest name them. `cannotOpenDetail` explains `cannotOpen`.
 */
const UPLOAD_STEP_MESSAGES = Object.freeze({
  notChecked: 'The selected file could not be checked. Upload it again.',
  notUploaded: 'The selected file could not be uploaded. Upload a different file.',
  noFile: 'Select a Word document to upload',
  notFound: 'Your upload could not be found. Upload the document again.',
  cannotOpen: 'This file cannot be opened',
  cannotOpenDetail: 'Check you selected the correct file and that it has not been corrupted, then upload it again. If this keeps happening, contact the support team.'
})

/**
 * Maps status IDs to their step state. Error states carry a default,
 * user-facing `message`; cdp-uploader supplies a more specific one for
 * rejected files, which takes precedence. `detail` is optional supporting
 * copy shown alongside `message`, for a failure that needs more explaining
 * than a single line.
 *
 * @type {Object<string, {stepId: string, label: string, percentage: number, isError: boolean, message?: string, detail?: string}>}
 */
const STEP_STATE_BY_STATUS = {
  [STATUS_IDS.UPLOADER_PENDING]: {
    stepId: STEP_IDS.SCANNING,
    label: 'Scanning for viruses',
    percentage: 50,
    isError: false
  },
  [STATUS_IDS.UPLOADER_COMPLETE]: {
    stepId: STEP_IDS.SCANNING,
    label: 'File scanned successfully',
    percentage: 100,
    isError: false
  },
  [STATUS_IDS.UPLOADER_FAILED]: {
    stepId: STEP_IDS.SCANNING,
    label: 'Scan failed',
    percentage: 50,
    isError: true,
    message: UPLOAD_STEP_MESSAGES.notChecked
  },
  [STATUS_IDS.UPLOADER_REJECTED]: {
    stepId: STEP_IDS.SCANNING,
    label: 'File rejected',
    percentage: 50,
    isError: true,
    message: UPLOAD_STEP_MESSAGES.notUploaded
  },
  [STATUS_IDS.UPLOADER_NO_FILE]: {
    stepId: STEP_IDS.SCANNING,
    label: 'No file uploaded',
    percentage: 50,
    isError: true,
    message: UPLOAD_STEP_MESSAGES.noFile
  },
  [STATUS_IDS.UPLOADER_MISSING]: {
    stepId: STEP_IDS.SCANNING,
    label: 'Upload not found',
    percentage: 50,
    isError: true,
    message: UPLOAD_STEP_MESSAGES.notFound
  },
  [STATUS_IDS.PARSE_STARTED]: {
    stepId: STEP_IDS.PARSE,
    label: PARSING_DOCUMENT_LABEL,
    percentage: 60,
    isError: false
  },
  [STATUS_IDS.PARSE_PENDING]: {
    stepId: STEP_IDS.PARSE,
    label: PARSING_DOCUMENT_LABEL,
    percentage: 75,
    isError: false
  },
  [STATUS_IDS.PARSE_COMPLETE]: {
    stepId: STEP_IDS.PARSE,
    label: 'Document parsed successfully',
    percentage: 100,
    isError: false
  },
  [STATUS_IDS.PARSE_FAILED]: {
    stepId: STEP_IDS.PARSE,
    label: 'File could not be opened',
    percentage: 75,
    isError: true,
    message: UPLOAD_STEP_MESSAGES.cannotOpen,
    detail: UPLOAD_STEP_MESSAGES.cannotOpenDetail
  },
  // The page links to the problems page, which says what stopped it.
  [STATUS_IDS.PARSE_UNSUPPORTED]: {
    stepId: STEP_IDS.PARSE,
    label: 'Document could not be converted',
    percentage: 75,
    isError: true
  }
}

/**
 * Look up the step state for a given status ID.
 * Falls back to 'uploader:pending' for unknown statuses.
 *
 * @param {string} statusId
 * @returns {{stepId: string, label: string, percentage: number, isError: boolean, message?: string, detail?: string}}
 */
function getStepState (statusId) {
  return STEP_STATE_BY_STATUS[statusId] ?? STEP_STATE_BY_STATUS[STATUS_IDS.UPLOADER_PENDING]
}

export {
  STEP_IDS,
  UPLOAD_STEP_MESSAGES,
  STATUS_IDS,
  STEPS,
  getStepState
}
