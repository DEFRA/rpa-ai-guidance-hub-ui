import { toLabels } from '../view-helpers.js'
import * as purposeController from './controller.js'
import { buildPurposeSchema } from './schemas/purpose-schema.js'
import { stopFailedParse, stopSubmitted } from '../../parse-guard.js'

const routes = [
  {
    method: 'GET',
    path: '/create-guidance/upload-guide/metadata/purpose',
    options: {
      app: { roleRequiredReason: 'set the purpose of a new guide' },
      pre: [{ method: stopFailedParse }, { method: stopSubmitted }]
    },
    handler: purposeController.getPurposeForm
  },
  {
    method: 'POST',
    path: '/create-guidance/upload-guide/metadata/purpose',
    options: {
      app: { roleRequiredReason: 'set the purpose of a new guide' },
      pre: [{ method: stopFailedParse }],
      validate: {
        payload: async (payload, options) => {
          const referenceOptions = await purposeController.getPurposeOptions()
          const schema = buildPurposeSchema(referenceOptions)

          const labelled = { ...payload }

          for (const [field, optionsKey] of [['systems', 'systemOptions'], ['audience', 'audienceOptions']]) {
            if (payload[field] !== undefined) {
              labelled[field] = toLabels(payload[field], referenceOptions[optionsKey])
            }
          }

          return schema.validateAsync(labelled, options)
        },
        failAction: purposeController.purposeFailAction
      }
    },
    handler: purposeController.savePurpose
  }
]

export {
  routes
}
