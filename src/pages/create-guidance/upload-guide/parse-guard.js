import { getStagedDocumentById } from '../../../services/staged-documents.js'
import { getGuideUpload } from '../session.js'
import { STEP_IDS } from './steps.js'

const PROCESSING_URL = '/create-guidance/upload-guide/processing'

/**
 * Route prerequisite for the pages after the upload: a file the API could not
 * parse goes no further. The processing page says why, or goes on to the page
 * that does, and from there the only way on is to start over. Following a
 * link or typing the address cannot get past it.
 *
 * A session with no checked file yet is let through: each page already sends
 * one with no upload back to the upload form. So is one whose parse the
 * session has seen complete, without asking the API again: a parse that
 * completed never fails after.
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
