import { requireFeature } from '../../../server/access-control/require-feature.js'
import { getGuideManagement } from './controller.js'

const routes = [
  {
    method: 'GET',
    path: '/admin/guides',
    options: {
      app: { roleRequiredReason: 'manage guides' },
      pre: [requireFeature('guideManagement')]
    },
    handler: getGuideManagement
  }
]

export {
  routes
}
