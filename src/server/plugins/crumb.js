import Crumb from '@hapi/crumb'

import { config } from '../../config/config.js'
import { CSRF_NAME } from '../../constants/csrf.js'

/**
 * CSRF protection: the token lives in a cookie and in each form body.
 * @satisfies {import('@hapi/hapi').Plugin}
 */
const crumb = {
  plugin: Crumb,
  options: {
    key: CSRF_NAME,
    // The token is only ever in the form body, so keep views out of it:
    // views.js hands it to the templates.
    addToViewContext: false,
    cookieOptions: {
      path: '/',
      isSecure: config.get('session.cookie.secure'),
      // Not Strict: a cross-site arrival (e.g. back from Entra sign-in)
      // would drop the cookie, mint a new token and break forms in open tabs.
      isSameSite: 'Lax'
    }
  }
}

export { crumb }
