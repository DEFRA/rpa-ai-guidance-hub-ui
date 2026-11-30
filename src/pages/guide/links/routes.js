import { getLinkPage, postChoice, postRemoveChoice } from './controller.js'

const LINK_PAGE = '/guides/{guideId}/links/{linkId}'

const routes = [
  {
    method: 'GET',
    path: LINK_PAGE,
    options: {
      app: { roleRequiredReason: 'see where a guide\'s links go' }
    },
    handler: getLinkPage
  },
  {
    method: 'POST',
    path: LINK_PAGE,
    options: {
      app: { roleRequiredReason: 'choose where a guide\'s links go' }
    },
    handler: postChoice
  },
  {
    method: 'POST',
    path: `${LINK_PAGE}/remove`,
    options: {
      app: { roleRequiredReason: 'choose where a guide\'s links go' }
    },
    handler: postRemoveChoice
  }
]

export {
  routes
}
