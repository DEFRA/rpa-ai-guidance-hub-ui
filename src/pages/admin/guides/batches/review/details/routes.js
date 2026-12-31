import { batchGuideOptions } from '../../../route-options.js'
import { getGuideDetails } from './controller.js'

const routes = [
  {
    method: 'GET',
    path: '/admin/guides/batches/{fileId}/guides/{guideFileId}',
    options: batchGuideOptions(),
    handler: getGuideDetails
  }
]

export {
  routes
}
