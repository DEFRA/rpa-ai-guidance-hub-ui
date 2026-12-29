import { statusCodes } from '../../../constants/status-codes.js'

const GUIDE_MANAGEMENT_VIEW = 'admin/guides/page.njk'

/**
 * The guide management page: what an administrator can do with guides.
 *
 * @param {import('@hapi/hapi').Request} _request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {import('@hapi/hapi').ResponseObject}
 */
function getGuideManagement (_request, h) {
  return h
    .view(GUIDE_MANAGEMENT_VIEW, {
      pageTitle: 'Guide management',
      page: 'guide management'
    })
    .code(statusCodes.HTTP_STATUS_OK)
}

export {
  getGuideManagement
}
