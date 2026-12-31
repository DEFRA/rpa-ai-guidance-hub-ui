import { batchOptions } from '../../route-options.js'
import { getBatchReview } from './controller.js'

const routes = [
  {
    method: 'GET',
    path: '/admin/guides/batches/{fileId}/review',
    options: batchOptions(),
    handler: getBatchReview
  }
]

export {
  routes
}
