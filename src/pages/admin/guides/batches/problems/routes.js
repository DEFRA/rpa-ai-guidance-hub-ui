import { batchOptions } from '../../route-options.js'
import { getBatchProblems } from './controller.js'

const routes = [
  {
    method: 'GET',
    path: '/admin/guides/batches/{fileId}/problems',
    options: batchOptions(),
    handler: getBatchProblems
  }
]

export {
  routes
}
