import { config } from '../../config/config.js'
import * as controller from './controller.js'
import { callbackPayloadSchema } from './schemas.js'

const isEntra = config.get('auth.provider') === 'entra'

const routes = [
  {
    method: 'GET',
    path: '/login',
    options: {
      auth: false
    },
    handler: isEntra ? controller.startEntraLogin : controller.loginAsDevUser
  },
  // The Entra redirect URI. Only exists for the 'entra' provider - the
  // 'local' provider signs in directly from `/login`. POST only: Entra sends
  // the code in a `form_post` body, so it never appears in a URL.
  ...(isEntra
    ? [{
        method: 'POST',
        path: '/login/callback',
        options: {
          auth: false,
          // Entra posts from its own origin, so the browser has no token to send.
          // The state cookie and the signed code already guard this route.
          plugins: { crumb: false },
          validate: {
            payload: callbackPayloadSchema,
            failAction: controller.rejectInvalidCallback
          }
        },
        handler: controller.handleEntraCallback
      }]
    : []),
  {
    method: 'GET',
    path: '/logout',
    options: {
      auth: {
        mode: 'try',
        strategy: 'session',
        // Users without Hub.Viewer must still be able to sign out
        access: { scope: false }
      }
    },
    handler: controller.logout
  }
]

export {
  routes
}
