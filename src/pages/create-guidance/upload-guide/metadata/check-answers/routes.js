import * as checkAnswersController from './controller.js'
import { stopFailedParse } from '../../parse-guard.js'

const routes = [
  {
    method: 'GET',
    path: '/create-guidance/upload-guide/metadata/check-answers',
    options: {
      app: { roleRequiredReason: 'check your answers before creating a guide' },
      pre: [{ method: stopFailedParse }]
    },
    handler: checkAnswersController.getCheckAnswers
  },
  {
    method: 'POST',
    path: '/create-guidance/upload-guide/metadata/check-answers',
    options: {
      app: { roleRequiredReason: 'create a new guide' },
      pre: [{ method: stopFailedParse }]
    },
    handler: checkAnswersController.convertDocument
  }
]

export {
  routes
}
