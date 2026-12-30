import { bulkUploadOptions } from '../../route-options.js'
import { getProcessingPage, getProcessingStatus } from './controller.js'

const routes = [
  {
    method: 'GET',
    path: '/admin/guides/upload/processing',
    options: bulkUploadOptions(),
    handler: getProcessingPage
  },
  {
    method: 'GET',
    path: '/admin/guides/upload/processing/status',
    options: bulkUploadOptions(),
    handler: getProcessingStatus
  }
]

export {
  routes
}
