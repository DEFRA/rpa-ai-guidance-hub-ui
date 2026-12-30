import { getScanProgress } from '../../../../services/bulk-upload.js'
import { getUploadId } from '../session.js'

/** @import { Request } from '@hapi/hapi' */
/** @import { ScanOutcome } from '../../../../services/upload-scan.js' */

/**
 * How far the scan of the session's zip file has got.
 *
 * @param {Request} request
 * @returns {Promise<ScanOutcome|null>} Null when the session has no upload
 * @throws {CdpUploaderError}
 */
async function getSessionScan (request) {
  const uploadId = getUploadId(request)

  return uploadId ? getScanProgress(uploadId) : null
}

export {
  getSessionScan
}
