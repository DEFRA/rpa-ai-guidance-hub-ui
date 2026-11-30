import { getLinkPage } from './controller.js'

const routes = [
  {
    method: 'GET',
    path: '/guides/{guideId}/links/{linkId}',
    options: {
      app: { roleRequiredReason: 'see where a guide\'s links go' }
    },
    handler: getLinkPage
  }
]

export {
  routes
}
