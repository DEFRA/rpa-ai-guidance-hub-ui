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

export {
  PROCESSING_URL,
  UPLOAD_URL,
  batchUrlOf,
  problemsUrlOf
}
