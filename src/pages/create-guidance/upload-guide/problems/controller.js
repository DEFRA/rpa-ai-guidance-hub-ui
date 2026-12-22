import { statusCodes } from '../../../../constants/status-codes.js'
import { getStagedDocumentById } from '../../../../services/staged-documents.js'
import { getGuideUpload } from '../../session.js'
import { problemCardsOf } from './problem-cards.js'
import { ProblemsViewModel } from './view-models.js'

const PROBLEMS_VIEW = 'create-guidance/upload-guide/problems/page.njk'
const UPLOAD_GUIDE_URL = '/create-guidance/upload-guide'
const PROCESSING_URL = '/create-guidance/upload-guide/processing'

/**
 * @private
 * What stopped the file's conversion: what its parse found, or, for a file
 * that parsed, what its save found.
 *
 * @param {import('../../../../services/staged-documents.js').StagedDocumentStatusModel|null} stagedDocument
 * @returns {import('../../../../services/staged-documents.js').ProblemModel[]}
 */
function _problemsOf (stagedDocument) {
  if (stagedDocument?.parsingStatus === 'failed') {
    return stagedDocument.parsingProblems
  }

  if (stagedDocument?.savingStatus === 'failed') {
    return stagedDocument.saveProblems
  }

  return []
}

/**
 * Say what stopped the session's file being converted, and how to fix it.
 * The way on is to upload the document again. With nothing to say, the processing page
 * says where the upload has got to.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {Promise<import('@hapi/hapi').ResponseObject>}
 */
async function getProblemsPage (request, h) {
  const upload = getGuideUpload(request)

  if (!upload?.fileId) {
    return h.redirect(UPLOAD_GUIDE_URL)
  }

  const cards = problemCardsOf(_problemsOf(await getStagedDocumentById(upload.fileId)))

  if (!cards.length) {
    return h.redirect(PROCESSING_URL)
  }

  return h.view(PROBLEMS_VIEW, new ProblemsViewModel({ cards }))
    .code(statusCodes.HTTP_STATUS_OK)
}

export {
  getProblemsPage
}
