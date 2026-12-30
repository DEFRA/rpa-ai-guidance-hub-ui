import { bulkUploadOptions } from '../route-options.js'
import { getUploadForm } from './controller.js'

const routes = [
  {
    method: 'GET',
    path: '/admin/guides/upload',
    options: bulkUploadOptions(),
    handler: getUploadForm
  }
]

export {
  routes
}
