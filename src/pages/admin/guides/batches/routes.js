import { batchOptions } from '../route-options.js'
import { getBatchPage, getBatchStatus } from './controller.js'

const routes = [
  {
    method: 'GET',
    path: '/admin/guides/batches/{fileId}',
    options: batchOptions(),
    handler: getBatchPage
  },
  {
    method: 'GET',
    path: '/admin/guides/batches/{fileId}/status',
    options: batchOptions(),
    handler: getBatchStatus
  }
]

export {
  routes
}
