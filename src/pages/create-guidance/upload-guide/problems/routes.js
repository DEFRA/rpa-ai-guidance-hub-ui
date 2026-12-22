import * as problemsController from './controller.js'

const routes = [
  {
    method: 'GET',
    path: '/create-guidance/upload-guide/problems',
    options: {
      app: { roleRequiredReason: 'see what stopped a guide being converted' }
    },
    handler: problemsController.getProblemsPage
  }
]

export {
  routes
}
