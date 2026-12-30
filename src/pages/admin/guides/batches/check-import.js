import * as bulkUploadService from '../../../../services/bulk-upload.js'
import { expiredProgress, importProgressOf } from '../checking/progress.js'
import { isAwaitingPickUp } from '../session.js'

/** @import { Request } from '@hapi/hapi' */
/** @import { ImportProgress } from '../../../../services/bulk-upload.js' */
/** @import { CheckingProgress } from '../checking/progress.js' */

const { IMPORT_OUTCOMES } = bulkUploadService

/**
 * @typedef {Object} ImportCheck
 * @property {boolean} isExpired - Expired, or never uploaded
 * @property {ImportProgress} imported
 * @property {CheckingProgress} progress
 */

/**
 * How far the API has got with a zip file, allowing it time to pick up one
 * that has only just been scanned.
 *
 * @param {Request} request
 * @param {string} fileId - The zip file's
 * @returns {Promise<ImportCheck>}
 * @throws {GuidanceApiError}
 */
async function checkImport (request, fileId) {
  const imported = await bulkUploadService.getImportProgress(fileId)
  const isMissing = imported.code === IMPORT_OUTCOMES.NOT_FOUND

  if (isMissing && !isAwaitingPickUp(request, fileId)) {
    return { isExpired: true, imported, progress: expiredProgress() }
  }

  return {
    isExpired: false,
    imported,
    progress: importProgressOf(fileId, imported)
  }
}

export {
  checkImport
}
