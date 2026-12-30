import { statusCodes } from '../../../../../constants/status-codes.js'
import { expiredPage } from '../../expired/view.js'
import { batchUrlOf } from '../../urls.js'
import { checkImport } from '../check-import.js'
import { DocumentProblemsViewModel } from './document-problems.js'
import { ManifestProblemsViewModel } from './manifest-problems.js'

/** @import { Request, ResponseObject, ResponseToolkit } from '@hapi/hapi' */

const DOCUMENTS_VIEW = 'admin/guides/batches/problems/documents.njk'
const MANIFEST_VIEW = 'admin/guides/batches/problems/manifest.njk'
const UNSUPPORTED_DOCUMENT = 'unsupported_document'

/**
 * What stops a zip file being published: its documents, once the manifest has
 * passed, or else the zip file or manifest.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @returns {Promise<ResponseObject>}
 */
async function getBatchProblems (request, h) {
  const { fileId } = request.params
  const { isExpired, imported, progress } = await checkImport(request, fileId)

  if (isExpired) {
    return expiredPage(h)
  }

  if (!progress.problemsUrl) {
    return h.redirect(batchUrlOf(fileId))
  }

  const { batch } = imported

  if (_areAllInDocuments(batch.problems)) {
    return h
      .view(DOCUMENTS_VIEW, new DocumentProblemsViewModel(batch))
      .code(statusCodes.HTTP_STATUS_OK)
  }

  return h
    .view(MANIFEST_VIEW, new ManifestProblemsViewModel(batch.problems))
    .code(statusCodes.HTTP_STATUS_OK)
}

/**
 * @private
 */
function _areAllInDocuments (problems) {
  if (!problems.length) {
    return false
  }

  return problems.every((problem) => problem.code === UNSUPPORTED_DOCUMENT)
}

export {
  getBatchProblems
}
