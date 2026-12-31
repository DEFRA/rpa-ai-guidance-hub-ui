import path from 'node:path'
import url from 'node:url'

import convict from 'convict'

import * as formats from './formats.js'

const dirname = path.dirname(url.fileURLToPath(import.meta.url))

const fourHoursMs = 14400000
const eightHoursMs = 28800000
const oneWeekMs = 604800000
const fiveHundredMegabytes = 500000000

const isProduction = process.env.NODE_ENV === 'production'
const isTest = process.env.NODE_ENV === 'test'
const isDevelopment = process.env.NODE_ENV === 'development'

const PERF_TEST_SIGN_IN_ENVIRONMENTS = new Set(['dev', 'test', 'perf-test'])

const REAL_ENTRA_AUTHORITY_HOST = 'https://login.microsoftonline.com'
const REAL_ENTRA_ONLY_ENVIRONMENTS = new Set(['prod', 'ext-test'])

const isLocalAuth = process.env.AUTH_PROVIDER === 'local'
const isFederatedAuth = process.env.ENTRA_CLIENT_AUTH === 'federated'

convict.addFormats(formats)

const config = convict({
  serviceVersion: {
    doc: 'The service version, this variable is injected into your docker container in CDP environments',
    format: String,
    nullable: true,
    default: null,
    env: 'SERVICE_VERSION'
  },
  host: {
    doc: 'The IP address to bind',
    format: 'ipaddress',
    default: '0.0.0.0',
    env: 'HOST'
  },
  port: {
    doc: 'The port to bind.',
    format: 'port',
    default: 3000,
    env: 'PORT'
  },
  staticCacheTimeout: {
    doc: 'Static cache timeout in milliseconds',
    format: Number,
    default: oneWeekMs,
    env: 'STATIC_CACHE_TIMEOUT'
  },
  serviceName: {
    doc: 'Applications Service Name',
    format: String,
    default: 'RPA Guidance Hub'
  },
  accessRequestEmail: {
    doc: 'Email address users are told to contact to request access to the service',
    format: String,
    default: 'AICapabilityAndEnablement@defra.gov.uk',
    env: 'ACCESS_REQUEST_EMAIL'
  },
  root: {
    doc: 'Project root',
    format: String,
    default: path.resolve(dirname, '../..')
  },
  assetPath: {
    doc: 'Asset path',
    format: String,
    default: '/public',
    env: 'ASSET_PATH'
  },
  cdpEnvironment: {
    doc: 'The CDP environment the service runs in, e.g. "perf-test". CDP injects it; set it to "local" when running outside CDP',
    format: String,
    default: null,
    env: 'CDP_ENVIRONMENT'
  },
  env: {
    doc: 'The application environment',
    format: ['production', 'development', 'test'],
    default: 'development',
    env: 'NODE_ENV'
  },
  isProduction: {
    doc: 'If this application running in the production environment',
    format: Boolean,
    default: isProduction
  },
  isDevelopment: {
    doc: 'If this application running in the development environment',
    format: Boolean,
    default: isDevelopment
  },
  isTest: {
    doc: 'If this application running in the test environment',
    format: Boolean,
    default: isTest
  },
  log: {
    enabled: {
      doc: 'Is logging enabled',
      format: Boolean,
      default: !isTest,
      env: 'LOG_ENABLED'
    },
    level: {
      doc: 'Logging level',
      format: ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'],
      default: 'info',
      env: 'LOG_LEVEL'
    },
    format: {
      doc: 'Format to output logs in.',
      format: ['ecs', 'pino-pretty'],
      default: isProduction ? 'ecs' : 'pino-pretty',
      env: 'LOG_FORMAT'
    },
    redact: {
      doc: 'Log paths to redact',
      format: Array,
      default: isProduction
        ? [
            'req.headers.authorization',
            'req.headers.cookie',
            'req.headers["x-perf-test-sign-in-secret"]',
            'res.headers'
          ]
        : []
    }
  },
  httpProxy: {
    doc: 'HTTP Proxy',
    format: String,
    nullable: true,
    default: null,
    env: 'HTTP_PROXY'
  },
  isSecureContextEnabled: {
    doc: 'Enable Secure Context',
    format: Boolean,
    default: isProduction,
    env: 'ENABLE_SECURE_CONTEXT'
  },
  session: {
    cache: {
      engine: {
        doc: 'backend cache is written to',
        format: ['redis', 'memory'],
        default: isProduction ? 'redis' : 'memory',
        env: 'SESSION_CACHE_ENGINE'
      },
      name: {
        doc: 'server side session cache name',
        format: String,
        default: 'session',
        env: 'SESSION_CACHE_NAME'
      },
      ttl: {
        doc: 'server side form data cache ttl, capped at 7 days',
        format: 'sessionTtl',
        default: fourHoursMs,
        env: 'SESSION_CACHE_TTL'
      }
    },
    auth: {
      cacheTtl: {
        doc: 'server side signed-in user cache ttl, capped at 7 days',
        format: 'sessionTtl',
        default: eightHoursMs,
        env: 'SESSION_AUTH_CACHE_TTL'
      },
      cookieTtl: {
        doc: 'signed-in user cookie ttl, an absolute limit from sign-in',
        format: 'sessionTtl',
        default: eightHoursMs,
        env: 'SESSION_AUTH_COOKIE_TTL'
      }
    },
    cookie: {
      ttl: {
        doc: 'Form data session cookie ttl',
        format: Number,
        default: fourHoursMs,
        env: 'SESSION_COOKIE_TTL'
      },
      password: {
        doc: 'session cookie password',
        format: String,
        default: null,
        env: 'SESSION_COOKIE_PASSWORD',
        sensitive: true
      },
      secure: {
        doc: 'set secure flag on cookie',
        format: Boolean,
        default: isProduction,
        env: 'SESSION_COOKIE_SECURE'
      }
    }
  },
  redis: {
    host: {
      doc: 'Redis cache host',
      format: String,
      default: '127.0.0.1',
      env: 'REDIS_HOST'
    },
    username: {
      doc: 'Redis cache username',
      format: String,
      default: null,
      nullable: !isProduction,
      env: 'REDIS_USERNAME'
    },
    password: {
      doc: 'Redis cache password',
      format: '*',
      default: null,
      nullable: !isProduction,
      sensitive: true,
      env: 'REDIS_PASSWORD'
    },
    keyPrefix: {
      doc: 'Redis cache key prefix name used to isolate the cached results across multiple clients',
      format: String,
      default: 'rpa-ai-guidance-hub-ui:',
      env: 'REDIS_KEY_PREFIX'
    },
    useSingleInstanceCache: {
      doc: 'Connect to a single instance of redis instead of a cluster.',
      format: Boolean,
      default: !isProduction,
      env: 'USE_SINGLE_INSTANCE_CACHE'
    },
    useTLS: {
      doc: 'Connect to redis using TLS',
      format: Boolean,
      default: isProduction,
      env: 'REDIS_TLS'
    }
  },
  nunjucks: {
    watch: {
      doc: 'Reload templates when they are changed.',
      format: Boolean,
      default: isDevelopment
    },
    noCache: {
      doc: 'Use a cache and recompile templates each time',
      format: Boolean,
      default: isDevelopment
    }
  },
  tracing: {
    header: {
      doc: 'Which header to track',
      format: String,
      default: 'x-cdp-request-id',
      env: 'TRACING_HEADER'
    }
  },
  webIdentityToken: {
    durationSeconds: {
      doc: 'Lifetime in seconds requested for the STS web identity token (60-3600)',
      format: 'nat',
      default: 300,
      env: 'WEB_IDENTITY_TOKEN_DURATION_SECONDS'
    },
    earlyRefreshMs: {
      doc: 'Fetch a new STS web identity token this many milliseconds before the cached one expires',
      format: Number,
      default: 60000,
      env: 'WEB_IDENTITY_TOKEN_EARLY_REFRESH_MS'
    }
  },
  guidanceApi: {
    auth: {
      doc: 'How requests to the guidance API are authenticated: "none", or "web-identity" (an AWS STS web identity token as a bearer token)',
      format: ['none', 'web-identity'],
      default: 'none',
      env: 'GUIDANCE_API_AUTH'
    },
    audience: {
      doc: 'Audience requested for the STS web identity token sent to the guidance API - the backend service, which must reject tokens for any other audience',
      format: String,
      default: 'rpa_ai_guidance_hub_api',
      env: 'GUIDANCE_API_AUDIENCE'
    },
    baseUrl: {
      doc: 'Backend API base URL for guidance operations',
      format: String,
      default: null,
      env: 'GUIDANCE_API_BASE_URL'
    },
    timeout: {
      doc: 'Timeout in milliseconds for guidance API requests',
      format: Number,
      default: 5000,
      env: 'GUIDANCE_API_TIMEOUT'
    }
  },
  searchApi: {
    auth: {
      doc: 'How requests to the search API are authenticated: "none", or "web-identity" (an AWS STS web identity token as a bearer token). The search service does not check tokens yet, so "none" until it does',
      format: ['none', 'web-identity'],
      default: 'none',
      env: 'SEARCH_API_AUTH'
    },
    audience: {
      doc: 'Audience requested for the STS web identity token sent to the search API - the search service, which must reject tokens for any other audience',
      format: String,
      default: 'rpa_ai_guidance_hub_search',
      env: 'SEARCH_API_AUDIENCE'
    },
    baseUrl: {
      doc: 'Search API base URL, for searching the guides. Required: the hub will not start without it. When the search service is unreachable or failing, the hub still lists every guide, saying search is not available',
      format: String,
      nullable: false,
      default: null,
      env: 'SEARCH_API_BASE_URL'
    },
    timeout: {
      doc: 'Timeout in milliseconds for search API requests',
      format: Number,
      default: 5000,
      env: 'SEARCH_API_TIMEOUT'
    }
  },
  cdpUploader: {
    baseUrl: {
      doc: 'CDP uploader service URL',
      format: String,
      default: null,
      env: 'CDP_UPLOADER_BASE_URL'
    },
    browserUrl: {
      doc: 'CDP uploader browser URL (only allowed in non-production)',
      format: function (val) {
        if (isProduction && val !== null) {
          throw new Error('CDP_UPLOADER_BROWSER_URL must not be set in production')
        }
        if (val !== null && typeof val !== 'string') {
          throw new Error('must be a string or null')
        }
      },
      default: null,
      nullable: true,
      env: 'CDP_UPLOADER_BROWSER_URL'
    },
    sourceDocsBucket: {
      doc: 'Source documents S3 bucket name',
      format: String,
      default: null,
      env: 'SOURCE_DOCS_S3_BUCKET'
    },
    requestTimeout: {
      doc: 'Timeout in milliseconds for requests to the CDP uploader service',
      format: Number,
      default: 5000,
      env: 'CDP_UPLOADER_REQUEST_TIMEOUT'
    },
    bulkMaxFileSize: {
      doc: 'Largest zip file of guides, in bytes, that can be uploaded in bulk',
      format: 'nat',
      default: fiveHundredMegabytes,
      env: 'CDP_UPLOADER_BULK_MAX_FILE_SIZE'
    }
  },
  featureFlags: {
    sbiBookmarks: {
      doc: 'Whether a guide can be bookmarked to an SBI application number, as well as to a case ID. When false (the default), the SBI choices are shown, disabled.',
      format: Boolean,
      default: false,
      env: 'FEATURE_SBI_BOOKMARKS'
    },
    guidePurpose: {
      doc: 'Whether readers are shown a guide\'s purpose and required knowledge and training. When false (the default), they are hidden everywhere outside the upload journey, which still asks for them.',
      format: Boolean,
      default: false,
      env: 'FEATURE_GUIDE_PURPOSE'
    },
    guideManagement: {
      doc: 'Whether administrators get the guide management pages. When false (the default), the pages are not found and the side navigation does not link to them.',
      format: Boolean,
      default: false,
      env: 'FEATURE_GUIDE_MANAGEMENT'
    }
  },
  googleTagManager: {
    containerId: {
      doc: 'Google Tag Manager container ID (e.g. "GTM-XXXXXXX"). When set, the service loads Google Analytics through Tag Manager and shows a cookie consent banner. When null, no analytics is injected at all.',
      format: (value) => {
        if (value && !/^GTM-[A-Z0-9]+$/.test(value)) {
          throw new TypeError('must be a Google Tag Manager container ID like GTM-XXXXXXX')
        }
      },
      default: null,
      env: 'GTM_CONTAINER_ID'
    }
  },
  auth: {
    provider: {
      doc: 'Authentication provider to use',
      format: isProduction ? ['entra'] : ['entra', 'local'],
      default: 'entra',
      env: 'AUTH_PROVIDER'
    },
    enforceRoles: {
      doc: 'Enforce roles: the service is restricted to users holding Hub.Viewer (the UAT pilot group), and editor pages to users also holding Hub.Editor. When false (the default), any signed-in user can use everything.',
      format: Boolean,
      default: false,
      env: 'AUTH_ENFORCE_ROLES'
    },
    entra: {
      tenantId: {
        doc: 'Entra ID (Azure AD) tenant ID (GUID) that issues tokens for this app registration',
        format: String,
        default: null,
        nullable: !isProduction,
        env: 'ENTRA_TENANT_ID'
      },
      clientId: {
        doc: 'Entra ID application (client) ID registered for this portal',
        format: String,
        default: null,
        nullable: !isProduction,
        env: 'ENTRA_CLIENT_ID'
      },
      clientAuth: {
        doc: 'Entra ID client auth mode: "secret" (client secret) or "federated" (AWS STS web identity token as client assertion)',
        format: ['secret', 'federated'],
        default: 'secret',
        env: 'ENTRA_CLIENT_AUTH'
      },
      clientSecret: {
        doc: 'Entra ID application client secret - only required when ENTRA_CLIENT_AUTH is "secret"',
        format: String,
        default: null,
        nullable: isLocalAuth || isFederatedAuth,
        env: 'ENTRA_CLIENT_SECRET',
        sensitive: true
      },
      federatedAudience: {
        doc: 'Audience requested for the STS web identity token used as the client assertion - must match the audience of the federated credential on the app registration',
        format: String,
        default: 'rpa_ai_guidance_hub_ui',
        env: 'ENTRA_FEDERATED_AUDIENCE'
      },
      authorityHost: {
        doc: 'Entra authority host used to build the authorize/token/JWKS/end-session endpoints. Point it at aice-entra-stub to sign in without real Entra; the app refuses to start if it is not real Entra on prod or ext-test',
        format: String,
        default: REAL_ENTRA_AUTHORITY_HOST,
        env: 'ENTRA_AUTHORITY_HOST'
      },
      redirectHost: {
        doc: 'Entra redirect host used to build the redirect URI for the OIDC flow',
        format: String,
        default: null,
        nullable: !isProduction,
        env: 'ENTRA_REDIRECT_HOST'
      },
      useRefreshTokens: {
        doc: 'Refresh the access token when it expires, so the session lasts until session.auth.cookieTtl. If false, the user is signed out when the access token expires (about an hour).',
        format: Boolean,
        default: false,
        env: 'ENTRA_USE_REFRESH_TOKENS'
      },
      refreshTokenAcquisitionTimeout: {
        doc: 'Timeout in milliseconds for acquiring a new access token using the refresh token.',
        format: Number,
        default: 5000,
        env: 'ENTRA_REFRESH_TOKEN_ACQUISITION_TIMEOUT'
      }
    },
    perfTest: {
      enabled: {
        doc: 'Lets the perf test suite sign in as the perf test user. Needs the secret too; the app refuses to start if it is on outside dev, test and perf-test',
        format: Boolean,
        default: false,
        env: 'PERF_TEST_SIGN_IN_ENABLED'
      },
      secret: {
        doc: 'Shared secret the perf test suite sends to sign in as the perf test user. The app refuses to start if it is set outside dev, test and perf-test',
        format: (value) => {
          if (value && value.length < 32) {
            throw new TypeError('must be at least 32 characters long')
          }
        },
        default: null,
        env: 'PERF_TEST_SIGN_IN_SECRET',
        sensitive: true
      }
    }
  },
})

config.validate({ allowed: 'strict' })

_assertPerfTestSignInAllowed()
_assertRealEntraWhereRequired()

/**
 * @private
 * Refuses to start when perf test sign-in is configured outside the allowed
 * environments, or switched on without a secret, so a misplaced setting stops
 * the deploy instead of opening a sign-in bypass.
 */
function _assertPerfTestSignInAllowed () {
  if (!_perfTestSignInConfigured()) {
    return
  }

  const environment = config.get('cdpEnvironment')

  if (!PERF_TEST_SIGN_IN_ENVIRONMENTS.has(environment)) {
    const described = environment ? `"${environment}"` : 'not set'

    throw new Error(`Perf test sign-in is configured but CDP_ENVIRONMENT is ${described}, which does not allow it`)
  }

  if (!config.get('auth.perfTest.secret')) {
    throw new Error('PERF_TEST_SIGN_IN_ENABLED is true but PERF_TEST_SIGN_IN_SECRET is not set')
  }
}

/**
 * @private
 * @returns {boolean}
 */
function _perfTestSignInConfigured () {
  if (config.get('auth.perfTest.enabled')) {
    return true
  }

  return Boolean(config.get('auth.perfTest.secret'))
}

/**
 * @private
 * Refuses to start when prod or ext-test would sign in through anything but
 * real Entra. An Entra stub there would let whoever reaches it sign in as
 * anyone.
 */
function _assertRealEntraWhereRequired () {
  const environment = config.get('cdpEnvironment')

  if (!REAL_ENTRA_ONLY_ENVIRONMENTS.has(environment)) {
    return
  }

  if (config.get('auth.entra.authorityHost') !== REAL_ENTRA_AUTHORITY_HOST) {
    throw new Error(`ENTRA_AUTHORITY_HOST must be ${REAL_ENTRA_AUTHORITY_HOST} when CDP_ENVIRONMENT is "${environment}"`)
  }
}

export { config }
