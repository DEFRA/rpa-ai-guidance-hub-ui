import { statusCodes } from '../../../../constants/status-codes.js'
import { UPLOAD_URL } from '../urls.js'

/** @import { ResponseObject, ResponseToolkit } from '@hapi/hapi' */

const EXPIRED_VIEW = 'admin/guides/expired/page.njk'

/**
 * Tell the user that an upload has expired, or never was.
 *
 * @param {ResponseToolkit} h
 * @returns {ResponseObject}
 */
function expiredPage (h) {
  return h
    .view(EXPIRED_VIEW, {
      pageTitle: 'We cannot find this upload',
      page: 'bulk upload expired',
      uploadUrl: UPLOAD_URL
    })
    .code(statusCodes.HTTP_STATUS_NOT_FOUND)
}

export {
  expiredPage
}
