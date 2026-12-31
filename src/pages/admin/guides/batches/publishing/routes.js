import { batchOptions } from '../../route-options.js'
import { getPublishingPage, getPublishingStatus } from './controller.js'

const routes = [
  {
    method: 'GET',
    path: '/admin/guides/batches/{fileId}/publishing',
    options: batchOptions(),
    handler: getPublishingPage
  },
  {
    method: 'GET',
    path: '/admin/guides/batches/{fileId}/publishing/status',
    options: batchOptions(),
    handler: getPublishingStatus
  }
]

export {
  routes
}
