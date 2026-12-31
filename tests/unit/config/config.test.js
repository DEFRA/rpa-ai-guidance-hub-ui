import { vi } from 'vitest'

const PERF_TEST_SECRET = 'perf-test-value-at-least-32-characters'

describe('#config', () => {
  describe('When running in the test environment', () => {
    test('Should use non-production defaults', async () => {
      const { config } = await import('../../../src/config/config.js')

      expect(config.get('log.format')).toBe('pino-pretty')
      expect(config.get('log.redact')).toEqual([])
      expect(config.get('session.cache.engine')).toBe('memory')
      expect(config.get('guidanceApi.baseUrl')).toBe('http://localhost:3001')
    })
  })

  describe('#auth.entra.useRefreshTokens', () => {
    const originalEnv = process.env.ENTRA_USE_REFRESH_TOKENS

    afterEach(() => {
      process.env.ENTRA_USE_REFRESH_TOKENS = originalEnv
      vi.resetModules()
    })

    test('Should default to false when not set', async () => {
      delete process.env.ENTRA_USE_REFRESH_TOKENS
      vi.resetModules()

      const { config } = await import('../../../src/config/config.js')

      expect(config.get('auth.entra.useRefreshTokens')).toBe(false)
    })

    test('Should override the default to true when ENTRA_USE_REFRESH_TOKENS is set', async () => {
      process.env.ENTRA_USE_REFRESH_TOKENS = 'true'
      vi.resetModules()

      const { config } = await import('../../../src/config/config.js')

      expect(config.get('auth.entra.useRefreshTokens')).toBe(true)
    })
  })

  describe('#session ttls', () => {
    afterEach(() => {
      vi.unstubAllEnvs()
      vi.resetModules()
    })

    test('defaults the signed-in user to 8 hours', async () => {
      const { config } = await import('../../../src/config/config.js')

      expect(config.get('session.auth.cookieTtl')).toBe(28800000)
      expect(config.get('session.auth.cacheTtl')).toBe(28800000)
    })

    test('defaults the form data to 4 hours', async () => {
      const { config } = await import('../../../src/config/config.js')

      expect(config.get('session.cookie.ttl')).toBe(14400000)
      expect(config.get('session.cache.ttl')).toBe(14400000)
    })

    test.each([
      ['SESSION_CACHE_TTL', 'session.cache.ttl'],
      ['SESSION_AUTH_CACHE_TTL', 'session.auth.cacheTtl'],
      ['SESSION_AUTH_COOKIE_TTL', 'session.auth.cookieTtl']
    ])('accepts %s of 7 days', async (name, key) => {
      vi.stubEnv(name, '604800000')

      const { config } = await import('../../../src/config/config.js')

      expect(config.get(key)).toBe(604800000)
    })

    test.each([
      ['SESSION_CACHE_TTL', 'session.cache.ttl'],
      ['SESSION_AUTH_CACHE_TTL', 'session.auth.cacheTtl'],
      ['SESSION_AUTH_COOKIE_TTL', 'session.auth.cookieTtl']
    ])('rejects %s above 7 days', async (name, key) => {
      vi.stubEnv(name, '604800001')

      await expect(import('../../../src/config/config.js')).rejects.toThrow(
        `${key}: must not exceed 7 days`
      )
    })
  })

  describe('#searchApi.baseUrl', () => {
    afterEach(() => {
      vi.unstubAllEnvs()
      vi.resetModules()
    })

    test('Should fail to load when SEARCH_API_BASE_URL is not set', async () => {
      vi.stubEnv('SEARCH_API_BASE_URL', undefined)
      vi.resetModules()

      await expect(import('../../../src/config/config.js')).rejects.toThrow('searchApi.baseUrl: must be of type String')
    })
  })

  describe('#auth.entra client credentials', () => {
    async function loadConfig () {
      vi.resetModules()

      return import('../../../src/config/config.js')
    }

    beforeEach(() => {
      vi.stubEnv('AUTH_PROVIDER', 'entra')
      vi.stubEnv('ENTRA_CLIENT_AUTH', undefined)
    })

    afterEach(() => {
      vi.unstubAllEnvs()
      vi.resetModules()
    })

    test('Should default to client secret auth', async () => {
      const { config } = await loadConfig()

      expect(config.get('auth.entra.clientAuth')).toBe('secret')
    })

    test('Should fail to load with client secret auth and no client secret', async () => {
      vi.stubEnv('ENTRA_CLIENT_SECRET', undefined)

      await expect(loadConfig()).rejects.toThrow('auth.entra.clientSecret: must be of type String')
    })

    test('Should load with federated auth and no client secret, defaulting the STS token request', async () => {
      vi.stubEnv('ENTRA_CLIENT_AUTH', 'federated')
      vi.stubEnv('ENTRA_CLIENT_SECRET', undefined)

      const { config } = await loadConfig()

      expect(config.get('auth.entra.federatedAudience')).toBe('rpa_ai_guidance_hub_ui')
      expect(config.get('webIdentityToken')).toEqual({
        durationSeconds: 300,
        earlyRefreshMs: 60000
      })
    })

    test('Should load with local auth and no client secret', async () => {
      vi.stubEnv('AUTH_PROVIDER', 'local')
      vi.stubEnv('ENTRA_CLIENT_SECRET', undefined)

      await expect(loadConfig()).resolves.toBeDefined()
    })
  })

  describe('guidanceApi auth', () => {
    async function loadConfig () {
      vi.resetModules()

      return import('../../../src/config/config.js')
    }

    afterEach(() => {
      vi.unstubAllEnvs()
      vi.resetModules()
    })

    test('defaults to no auth', async () => {
      vi.stubEnv('GUIDANCE_API_AUTH', undefined)
      vi.stubEnv('GUIDANCE_API_AUDIENCE', undefined)

      const { config } = await loadConfig()

      expect(config.get('guidanceApi.auth')).toBe('none')
      expect(config.get('guidanceApi.audience')).toBe('rpa_ai_guidance_hub_api')
    })

    test('fails to load when GUIDANCE_API_AUTH is not a known mode', async () => {
      vi.stubEnv('GUIDANCE_API_AUTH', 'webidentity')

      await expect(loadConfig()).rejects.toThrow('guidanceApi.auth')
    })
  })

  describe('When running in the production environment', () => {
    beforeEach(() => {
      vi.stubEnv('NODE_ENV', 'production')
      vi.resetModules()
    })

    afterEach(() => {
      vi.unstubAllEnvs()
      vi.resetModules()
    })

    test('Should use production defaults', async () => {
      delete process.env.AUTH_PROVIDER
      vi.resetModules()

      const { config } = await import('../../../src/config/config.js')

      expect(config.get('log.format')).toBe('ecs')
      expect(config.get('log.redact')).toEqual([
        'req.headers.authorization',
        'req.headers.cookie',
        'req.headers["x-perf-test-sign-in-secret"]',
        'res.headers'
      ])
      expect(config.get('session.cache.engine')).toBe('redis')
    })

    test('Should default to `entra` provider in production', async () => {
      vi.stubEnv('AUTH_PROVIDER', 'entra')
      vi.resetModules()

      const { config } = await import('../../../src/config/config.js')

      expect(config.get('auth.provider')).toBe('entra')
    })

    test('Should reject non-`entra` AUTH_PROVIDER in production', async () => {
      vi.stubEnv('AUTH_PROVIDER', 'local')
      vi.resetModules()

      await expect(import('../../../src/config/config.js')).rejects.toThrow()
    })
  })

  describe('#cdpUploader.browserUrl', () => {
    const originalBrowser = process.env.CDP_UPLOADER_BROWSER_URL

    afterEach(() => {
      if (originalBrowser === undefined) delete process.env.CDP_UPLOADER_BROWSER_URL
      else process.env.CDP_UPLOADER_BROWSER_URL = originalBrowser
      vi.unstubAllEnvs()
      vi.resetModules()
    })

    test('Should reject when CDP_UPLOADER_BROWSER_URL is set in production', async () => {
      vi.stubEnv('NODE_ENV', 'production')
      vi.stubEnv('CDP_UPLOADER_BROWSER_URL', 'https://uploader.example')
      vi.resetModules()

      await expect(import('../../../src/config/config.js')).rejects.toThrow(/CDP_UPLOADER_BROWSER_URL must not be set/)
    })

    test('Should allow null CDP_UPLOADER_BROWSER_URL in production', async () => {
      vi.stubEnv('NODE_ENV', 'production')
      delete process.env.CDP_UPLOADER_BROWSER_URL
      vi.resetModules()

      const { config } = await import('../../../src/config/config.js')
      expect(config).toBeDefined()
    })

    test('Should allow CDP_UPLOADER_BROWSER_URL in non-production', async () => {
      vi.stubEnv('NODE_ENV', 'development')
      vi.stubEnv('CDP_UPLOADER_BROWSER_URL', 'https://uploader.example')
      vi.resetModules()

      const { config } = await import('../../../src/config/config.js')
      expect(config.get('cdpUploader.browserUrl')).toBe('https://uploader.example')
    })
  })

  describe('#cdpUploader.bulkMaxFileSize', () => {
    afterEach(() => {
      vi.unstubAllEnvs()
      vi.resetModules()
    })

    test('defaults to 500MB', async () => {
      const { config } = await import('../../../src/config/config.js')

      expect(config.get('cdpUploader.bulkMaxFileSize')).toBe(500000000)
    })

    test('is set by CDP_UPLOADER_BULK_MAX_FILE_SIZE', async () => {
      vi.stubEnv('CDP_UPLOADER_BULK_MAX_FILE_SIZE', '250000000')
      vi.resetModules()

      const { config } = await import('../../../src/config/config.js')

      expect(config.get('cdpUploader.bulkMaxFileSize')).toBe(250000000)
    })
  })

  describe('#googleTagManager.containerId', () => {
    afterEach(() => {
      vi.unstubAllEnvs()
      vi.resetModules()
    })

    async function loadConfig () {
      vi.resetModules()

      return (await import('../../../src/config/config.js')).config
    }

    test('Should default to no analytics', async () => {
      const config = await loadConfig()

      expect(config.get('googleTagManager.containerId')).toBeNull()
    })

    test('Should accept a Tag Manager container ID', async () => {
      vi.stubEnv('GTM_CONTAINER_ID', 'GTM-ABC123')
      const config = await loadConfig()

      expect(config.get('googleTagManager.containerId')).toBe('GTM-ABC123')
    })

    test('Should reject a Google Analytics measurement ID', async () => {
      vi.stubEnv('GTM_CONTAINER_ID', 'G-ABC123')

      await expect(loadConfig()).rejects.toThrow(/GTM-XXXXXXX/)
    })
  })

  describe('#cdpEnvironment', () => {
    afterEach(() => {
      vi.unstubAllEnvs()
      vi.resetModules()
    })

    test('fails without CDP_ENVIRONMENT', async () => {
      vi.stubEnv('CDP_ENVIRONMENT', undefined)
      vi.resetModules()

      await expect(import('../../../src/config/config.js'))
        .rejects.toThrow('cdpEnvironment: must be of type String')
    })
  })

  describe('#auth.entra.authorityHost', () => {
    const REAL_ENTRA = 'https://login.microsoftonline.com'
    const STUB = 'https://aice-entra-stub.example.test'

    afterEach(() => {
      vi.unstubAllEnvs()
      vi.resetModules()
    })

    async function loadConfig () {
      vi.resetModules()

      return (await import('../../../src/config/config.js')).config
    }

    test.each(['prod', 'ext-test'])('refuses an Entra stub on %s', async (environment) => {
      vi.stubEnv('CDP_ENVIRONMENT', environment)
      vi.stubEnv('ENTRA_AUTHORITY_HOST', STUB)

      await expect(loadConfig()).rejects.toThrow(`ENTRA_AUTHORITY_HOST must be ${REAL_ENTRA} when CDP_ENVIRONMENT is "${environment}"`)
    })

    test.each(['prod', 'ext-test'])('defaults to real Entra on %s', async (environment) => {
      vi.stubEnv('CDP_ENVIRONMENT', environment)
      vi.stubEnv('ENTRA_AUTHORITY_HOST', undefined)

      const config = await loadConfig()

      expect(config.get('auth.entra.authorityHost')).toBe(REAL_ENTRA)
    })

    test.each(['local', 'dev', 'test', 'perf-test'])('allows an Entra stub on %s', async (environment) => {
      vi.stubEnv('CDP_ENVIRONMENT', environment)
      vi.stubEnv('ENTRA_AUTHORITY_HOST', STUB)

      const config = await loadConfig()

      expect(config.get('auth.entra.authorityHost')).toBe(STUB)
    })
  })

  describe('#auth.perfTest', () => {
    afterEach(() => {
      vi.unstubAllEnvs()
      vi.resetModules()
    })

    async function loadConfig () {
      vi.resetModules()

      return (await import('../../../src/config/config.js')).config
    }

    test('off by default', async () => {
      const config = await loadConfig()

      expect(config.get('auth.perfTest.enabled')).toBe(false)
      expect(config.get('auth.perfTest.secret')).toBeNull()
    })

    test('rejects a short secret', async () => {
      vi.stubEnv('PERF_TEST_SIGN_IN_SECRET', 'too-short')

      await expect(loadConfig()).rejects.toThrow(/at least 32 characters/)
    })

    test.each(['dev', 'test', 'perf-test'])('allowed on %s', async (environment) => {
      vi.stubEnv('CDP_ENVIRONMENT', environment)
      vi.stubEnv('PERF_TEST_SIGN_IN_ENABLED', 'true')
      vi.stubEnv('PERF_TEST_SIGN_IN_SECRET', PERF_TEST_SECRET)

      const config = await loadConfig()

      expect(config.get('auth.perfTest.enabled')).toBe(true)
      expect(config.get('auth.perfTest.secret')).toBe(PERF_TEST_SECRET)
    })

    test.each(['prod', 'ext-test', 'management', 'infra-dev', 'local'])('secret fails on %s', async (environment) => {
      vi.stubEnv('CDP_ENVIRONMENT', environment)
      vi.stubEnv('PERF_TEST_SIGN_IN_SECRET', PERF_TEST_SECRET)

      await expect(loadConfig()).rejects.toThrow(`CDP_ENVIRONMENT is "${environment}"`)
    })

    test('flag fails on prod', async () => {
      vi.stubEnv('CDP_ENVIRONMENT', 'prod')
      vi.stubEnv('PERF_TEST_SIGN_IN_ENABLED', 'true')

      await expect(loadConfig()).rejects.toThrow('CDP_ENVIRONMENT is "prod"')
    })

    test('fails without an environment', async () => {
      vi.stubEnv('CDP_ENVIRONMENT', '')
      vi.stubEnv('PERF_TEST_SIGN_IN_SECRET', PERF_TEST_SECRET)

      await expect(loadConfig()).rejects.toThrow(/CDP_ENVIRONMENT is not set/)
    })

    test('flag fails without the secret', async () => {
      vi.stubEnv('CDP_ENVIRONMENT', 'perf-test')
      vi.stubEnv('PERF_TEST_SIGN_IN_ENABLED', 'true')

      await expect(loadConfig()).rejects.toThrow(/PERF_TEST_SIGN_IN_SECRET is not set/)
    })
  })
})
