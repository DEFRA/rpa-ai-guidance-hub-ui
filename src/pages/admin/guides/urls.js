const GUIDE_MANAGEMENT_URL = '/admin/guides'
const UPLOAD_URL = `${GUIDE_MANAGEMENT_URL}/upload`
const PROCESSING_URL = `${UPLOAD_URL}/processing`

/**
 * @param {string} fileId - The zip file's
 * @returns {string} Where a zip file is followed once it is scanned
 */
function batchUrlOf (fileId) {
  return `${GUIDE_MANAGEMENT_URL}/batches/${encodeURIComponent(fileId)}`
}

/**
 * @param {string} fileId - The zip file's
 * @returns {string}
 */
function problemsUrlOf (fileId) {
  return `${batchUrlOf(fileId)}/problems`
}

/**
 * @param {string} fileId - The zip file's
 * @returns {string}
 */
function reviewUrlOf (fileId) {
  return `${batchUrlOf(fileId)}/review`
}

/**
 * @param {string} fileId - The zip file's
 * @returns {string}
 */
function publishingUrlOf (fileId) {
  return `${batchUrlOf(fileId)}/publishing`
}

/**
 * @param {string} fileId - The zip file's
 * @returns {string}
 */
function resultsUrlOf (fileId) {
  return `${batchUrlOf(fileId)}/results`
}

/**
 * @param {string} fileId - The zip file's
 * @param {string} guideFileId
 * @returns {string}
 */
function guideDetailsUrlOf (fileId, guideFileId) {
  return `${batchUrlOf(fileId)}/guides/${encodeURIComponent(guideFileId)}`
}

export {
  GUIDE_MANAGEMENT_URL,
  PROCESSING_URL,
  UPLOAD_URL,
  batchUrlOf,
  guideDetailsUrlOf,
  problemsUrlOf,
  publishingUrlOf,
  resultsUrlOf,
  reviewUrlOf
}
