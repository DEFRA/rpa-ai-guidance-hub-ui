const UPLOAD_URL = '/admin/guides/upload'
const PROCESSING_URL = `${UPLOAD_URL}/processing`

/**
 * @param {string} fileId - The zip file's
 * @returns {string} Where a zip file is followed once it is scanned
 */
function batchUrlOf (fileId) {
  return `/admin/guides/batches/${encodeURIComponent(fileId)}`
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
 * @param {string} guideFileId
 * @returns {string}
 */
function guideDetailsUrlOf (fileId, guideFileId) {
  return `${batchUrlOf(fileId)}/guides/${encodeURIComponent(guideFileId)}`
}

export {
  PROCESSING_URL,
  UPLOAD_URL,
  batchUrlOf,
  guideDetailsUrlOf,
  problemsUrlOf,
  reviewUrlOf
}
