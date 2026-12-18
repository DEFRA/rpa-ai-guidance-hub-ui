import { ecsFormat } from '@elastic/ecs-pino-format'

import { config } from '../../config/config.js'
import { redactRequest } from './utils/redact-request.js'
import { redactResponse } from './utils/redact-response.js'

const formatters = {
  ecs: {
    ...ecsFormat()
  },
  'pino-pretty': {
    transport: {
      target: 'pino-pretty'
    }
  }
}

const options = {
  enabled: config.get('log.enabled'),
  redact: {
    paths: config.get('log.redact'),
    remove: true
  },
  level: config.get('log.level'),
  serializers: { req: redactRequest, res: redactResponse },
  ...formatters[config.get('log.format')],
  nesting: true
}

export { options }
