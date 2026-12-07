import path from 'node:path'

import { metrics } from '@defra/cdp-metrics'
import { secureContext } from '@defra/hapi-secure-context'

import Hapi from '@hapi/hapi'
import HapiCookie from '@hapi/cookie'
import Crumb from '@hapi/crumb'
import { CSRF_NAME } from '../constants/csrf.js'
import HapiInert from '@hapi/inert'
import Scooter from '@hapi/scooter'
import HapiPino from 'hapi-pino'

import { config } from '../config/config.js'
import { catchAll } from './catch-all.js'
import { addSideNavLists } from './side-nav-lists.js'
import { options as loggerOptions } from '../infra/logging/options.js'

import { cookieConsent } from './cookie-consent.js'
import { auth } from './plugins/auth/auth.js'
import { contentSecurityPolicy } from './plugins/content-security-policy.js'
import { guideTiming } from './plugins/guide-timing.js'
import { requestTracing } from './plugins/request-tracing.js'
import { router } from './plugins/router.js'
import { serveStaticFiles } from './plugins/serve-static-files.js'
import { sessionCache } from './plugins/session-cache/session-cache.js'
import { getCacheEngine } from './plugins/session-cache/cache-engine.js'
import { viewPlugin } from './plugins/views.js'
import { pulse } from './plugins/pulse.js'
import { proxyAgents } from './plugins/proxy-agents.js'

/**
 * Creates and configures a Hapi.Server instance
 *
 * @returns {Promise<Hapi.Server>} A promise representing a Hapi server instance
 */
async function createServer () {
  const server = Hapi.server({
    host: config.get('host'),
    port: config.get('port'),
    routes: {
      validate: {
        options: {
          abortEarly: false,
          // Crumb takes its token out of the payload before validation, but
          // forms may still carry other fields a schema doesn't name; strip
          // unvalidated keys so they don't fail strict object validation.
          stripUnknown: true
        }
      },
      files: {
        relativeTo: path.resolve(config.get('root'), '.public')
      },
      security: {
        hsts: {
          maxAge: 31536000,
          includeSubDomains: true,
          preload: false
        },
        xss: 'enabled',
        noSniff: true,
        xframe: 'sameorigin'
      }
    },
    router: {
      stripTrailingSlash: true
    },
    cache: [
      {
        name: config.get('session.cache.name'),
        engine: getCacheEngine(config.get('session.cache.engine'))
      }
    ],
    state: {
      strictHeader: false
    }
  })

  await server.register({
    plugin: HapiPino,
    options: loggerOptions
  })

  const plugins = [
    proxyAgents,
    requestTracing,
    metrics,
    guideTiming,
    secureContext,
    pulse,
    sessionCache,
    HapiCookie,
    Scooter,
    HapiInert,
    serveStaticFiles,
    cookieConsent,
    viewPlugin,
    auth,
    {
      plugin: Crumb,
      options: {
        key: CSRF_NAME,
        // The token is only ever in the form body, so keep views out of it:
        // views.js hands it to the templates.
        addToViewContext: false,
        cookieOptions: {
          path: '/',
          isSecure: config.get('session.cookie.secure'),
          isSameSite: 'Strict'
        }
      }
    },
    router
  ]

  // Disable the content security policy plugin if the CDP Uploader browser URL
  // is configured for local development (browser posts directly to an external origin)
  if (!config.get('cdpUploader.browserUrl')) {
    plugins.push(contentSecurityPolicy)
  }

  server.app.cache = server.cache({
    cache: config.get('session.cache.name'),
    segment: 'auth-session',
    expiresIn: config.get('session.cache.ttl')
  })

  await server.register(plugins)

  server.ext('onPreResponse', addSideNavLists)
  server.ext('onPreResponse', catchAll)

  return server
}

/**
 * Helper function to start the Hapi server
 *
 * @param {Hapi.Server} server - The Hapi server instance to start
 *
 * @returns {Promise<void>} A promise that resolves when the server has started
 */
async function startServer (server) {
  await server.start()

  server.logger.info('Server started successfully')
  server.logger.info(
    `Access your frontend on http://localhost:${config.get('port')}`
  )
}

export { createServer, startServer }
