import { batchOptions } from '../../route-options.js'
import { getBatchReview, postBatchReview } from './controller.js'

const routes = [
  {
    method: 'GET',
    path: '/admin/guides/batches/{fileId}/review',
    options: batchOptions(),
    handler: getBatchReview
  },
  {
    method: 'POST',
    path: '/admin/guides/batches/{fileId}/review',
    options: batchOptions(),
    handler: postBatchReview
  }
]

export {
  routes
}
