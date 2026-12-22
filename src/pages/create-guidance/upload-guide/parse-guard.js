import { getStagedDocumentById } from '../../../services/staged-documents.js'
import { getGuideUpload } from '../session.js'
import { STEP_IDS } from './steps.js'

const PROCESSING_URL = '/create-guidance/upload-guide/processing'

/**
 * Route prerequisite that sends a file that failed parsing back to the
 * processing page.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<symbol|import('@hapi/hapi').ResponseObject>}
 */
async function stopFailedParse (request, h) {
  const upload = getGuideUpload(request)

  if (!upload?.fileId) {
    return h.continue
  }

  if (upload.completedStepIds.includes(STEP_IDS.PARSE)) {
    return h.continue
  }

  const stagedDocument = await getStagedDocumentById(upload.fileId)

  if (stagedDocument?.parsingStatus !== 'failed') {
    return h.continue
  }

  return h.redirect(PROCESSING_URL).takeover()
}

export {
  stopFailedParse
}
