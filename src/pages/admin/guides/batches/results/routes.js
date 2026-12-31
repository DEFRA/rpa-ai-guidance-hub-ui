import { batchOptions } from '../../route-options.js'
import { getResults, postRetry } from './controller.js'

const routes = [
  {
    method: 'GET',
    path: '/admin/guides/batches/{fileId}/results',
    options: batchOptions(),
    handler: getResults
  },
  {
    method: 'POST',
    path: '/admin/guides/batches/{fileId}/results',
    options: batchOptions(),
    handler: postRetry
  }
]

export {
  routes
}
