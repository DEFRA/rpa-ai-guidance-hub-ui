import { describe, test, expect, beforeEach, vi } from 'vitest'
import { JSDOM } from 'jsdom'

const mockExistsSync = vi.fn()
const mockReadFileSync = vi.fn()
const mockNunjucksConfigure = vi.fn()
const mockNunjucksCompile = vi.fn()
const mockAddFilter = vi.fn()

vi.mock('node:fs', () => ({
  default: {
    existsSync: mockExistsSync,
    readFileSync: mockReadFileSync
  }
}))

vi.mock('nunjucks', () => ({
  default: {
    configure: mockNunjucksConfigure,
    compile: mockNunjucksCompile,
    runtime: { markSafe: value => ({ safe: String(value) }) }
  }
}))

describe('views plugin', () => {
  beforeEach(() => {
    mockExistsSync.mockReset()
    mockReadFileSync.mockReset()
    mockNunjucksConfigure.mockReset()
    mockNunjucksCompile.mockReset()
    mockAddFilter.mockReset()
    vi.resetModules()

    mockExistsSync.mockReturnValue(true)
  })

  describe('Context configuration', () => {
    beforeEach(() => {
      mockReadFileSync.mockReturnValue(
        JSON.stringify({
          'src/client/javascripts/application.js': {
            file: 'assets/application-Bg4qT4NN.js',
            name: 'application',
            src: 'src/client/javascripts/application.js',
            isEntry: true
          },
          'src/client/stylesheets/application.scss': {
            file: 'assets/applicationCss-hc2psTaB.css',
            name: 'applicationCss',
            src: 'src/client/stylesheets/application.scss',
            isEntry: true
          }
        })
      )

      mockNunjucksConfigure.mockReturnValue({ addFilter: vi.fn() })
    })

    test('Should provide correct context properties', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const ctx = viewPlugin.options.context()

      expect(ctx).toEqual(
        expect.objectContaining({
          assetPath: '/public/assets',
          getAssetPath: expect.any(Function),
          serviceName: 'RPA Guidance Hub'
        })
      )
    })

    test('hides the guide purpose by default', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      expect(viewPlugin.options.context().featureFlags).toEqual({ guidePurpose: false })
    })

    test('shows the guide purpose when switched on', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')
      const { config } = await import('../../../../src/config/config.js')

      config.set('featureFlags.guidePurpose', true)

      expect(viewPlugin.options.context().featureFlags).toEqual({ guidePurpose: true })
    })

    test('Should provide correct assetPath in context', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const ctx = viewPlugin.options.context()

      expect(ctx.assetPath).toBe('/public/assets')
    })

    test('Should provide correct serviceName in context', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const ctx = viewPlugin.options.context()

      expect(ctx.serviceName).toBe('RPA Guidance Hub')
    })

    test('Should expose cspNonce when Blankie is registered', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const mockRequest = {
        plugins: {
          blankie: {
            nonces: { script: 'sha256-abc', style: 'sha256-def' }
          }
        }
      }

      const ctx = viewPlugin.options.context(mockRequest)

      expect(ctx.cspNonce).toEqual({
        script: 'sha256-abc',
        style: 'sha256-def'
      })
    })

    test('Should have empty cspNonce when Blankie is not registered', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const mockRequest = { plugins: {} }

      const ctx = viewPlugin.options.context(mockRequest)

      expect(ctx.cspNonce).toBeUndefined()
    })

    test('Should have empty cspNonce when Blankie registered but nonces not generated', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const mockRequest = { plugins: { blankie: {} } }

      const ctx = viewPlugin.options.context(mockRequest)

      expect(ctx.cspNonce).toBeUndefined()
    })

    test('Should expose isAuthenticated and userDisplayName when request is authenticated', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const mockRequest = {
        auth: {
          isAuthenticated: true,
          credentials: {
            roles: ['Hub.Viewer'],
            profile: { displayName: 'Jane Doe', roles: ['Hub.Viewer'] }
          }
        }
      }

      const ctx = viewPlugin.options.context(mockRequest)

      expect(ctx.isAuthenticated).toBe(true)
      expect(ctx.userDisplayName).toBe('Jane Doe')
      expect(ctx.roles).toEqual(['Hub.Viewer'])
    })

    test('Should expose roles from credentials.roles', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const mockRequest = {
        auth: {
          isAuthenticated: true,
          credentials: { roles: ['Hub.Editor'], profile: { roles: ['Hub.Editor'] } }
        }
      }

      expect(viewPlugin.options.context(mockRequest).roles).toEqual(['Hub.Editor'])
    })

    describe('isAdmin', () => {
      function requestWith (roles) {
        return {
          auth: { isAuthenticated: true, credentials: { roles, profile: { roles } } }
        }
      }

      test('is true for an administrator', async () => {
        const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

        const ctx = viewPlugin.options.context(requestWith(['Hub.Viewer', 'Hub.Admin']))

        expect(ctx.isAdmin).toBe(true)
      })

      test('is false for a maintainer who is not an administrator', async () => {
        const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

        const ctx = viewPlugin.options.context(requestWith(['Hub.Viewer', 'Hub.Editor']))

        expect(ctx.isAdmin).toBe(false)
      })

      test('is true for anyone when roles are not enforced', async () => {
        // The modules are reset for each test, so this config is the one the
        // plugin reads, and it goes with them
        const { config } = await import('../../../../src/config/config.js')
        config.set('auth.enforceRoles', false)
        const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

        const ctx = viewPlugin.options.context(requestWith([]))

        expect(ctx.isAdmin).toBe(true)
      })
    })

    test('Should expose userRolesCaption formatted as friendly role names', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const singleRoleRequest = {
        auth: {
          isAuthenticated: true,
          credentials: { roles: ['Hub.Editor'], profile: { roles: ['Hub.Editor'] } }
        }
      }
      expect(viewPlugin.options.context(singleRoleRequest).userRolesCaption).toBe('Maintainer')

      const viewerRoleRequest = {
        auth: {
          isAuthenticated: true,
          credentials: { roles: ['Hub.Viewer'], profile: { roles: ['Hub.Viewer'] } }
        }
      }
      expect(viewPlugin.options.context(viewerRoleRequest).userRolesCaption).toBe('Viewer')

      const bothRolesRequest = {
        auth: {
          isAuthenticated: true,
          credentials: { roles: ['Hub.Editor', 'Hub.Viewer'], profile: { roles: ['Hub.Editor', 'Hub.Viewer'] } }
        }
      }
      expect(viewPlugin.options.context(bothRolesRequest).userRolesCaption).toBe('Viewer, Maintainer')

      const unknownRoleRequest = {
        auth: {
          isAuthenticated: true,
          credentials: { roles: ['CustomRole'], profile: { roles: ['CustomRole'] } }
        }
      }
      expect(viewPlugin.options.context(unknownRoleRequest).userRolesCaption).toBeNull()

      const emptyRolesRequest = {
        auth: {
          isAuthenticated: true,
          credentials: { roles: [], profile: { roles: [] } }
        }
      }
      expect(viewPlugin.options.context(emptyRolesRequest).userRolesCaption).toBeNull()

      expect(viewPlugin.options.context().userRolesCaption).toBeNull()
    })

    test('Should default roles to empty array when unauthenticated', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      expect(viewPlugin.options.context().roles).toEqual([])
      expect(viewPlugin.options.context({ auth: { isAuthenticated: false } }).roles).toEqual([])
    })

    test('Should have isAuthenticated false and userDisplayName null when no request is provided', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const ctx = viewPlugin.options.context()

      expect(ctx.isAuthenticated).toBe(false)
      expect(ctx.userDisplayName).toBeNull()
    })

    test('Should have isAuthenticated false and userDisplayName null when request is not authenticated', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const mockRequest = { auth: { isAuthenticated: false } }

      const ctx = viewPlugin.options.context(mockRequest)

      expect(ctx.isAuthenticated).toBe(false)
      expect(ctx.userDisplayName).toBeNull()
    })

    test('Should have no userDisplayName when the profile has none (Entra may omit the name claim)', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const mockRequest = {
        auth: {
          isAuthenticated: true,
          credentials: { roles: [], profile: { roles: [] } }
        }
      }

      const ctx = viewPlugin.options.context(mockRequest)

      expect(ctx.isAuthenticated).toBe(true)
      expect(ctx.userDisplayName).toBeUndefined()
    })
  })

  describe('Vite manifest handling', () => {
    beforeEach(() => {
      mockNunjucksConfigure.mockReturnValue({ addFilter: vi.fn() })
    })

    test('Should read vite manifest file', async () => {
      mockReadFileSync.mockReturnValue(
        JSON.stringify({
          'src/client/javascripts/application.js': {
            file: 'assets/application-Bg4qT4NN.js',
            name: 'application',
            src: 'src/client/javascripts/application.js',
            isEntry: true
          }
        })
      )

      await import('../../../../src/server/plugins/views.js')

      expect(mockReadFileSync).toHaveBeenCalledWith(
        expect.stringContaining('.vite/manifest.json'),
        'utf8'
      )
    })

    test('Should parse vite manifest JSON', async () => {
      mockReadFileSync.mockReturnValue(
        JSON.stringify({
          'src/client/javascripts/application.js': {
            file: 'assets/application-Bg4qT4NN.js',
            name: 'application',
            src: 'src/client/javascripts/application.js',
            isEntry: true
          },
          'src/client/stylesheets/application.scss': {
            file: 'assets/applicationCss-hc2psTaB.css',
            name: 'applicationCss',
            src: 'src/client/stylesheets/application.scss',
            isEntry: true
          }
        })
      )

      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      // Test that getAssetPath uses the parsed manifest
      const ctx = viewPlugin.options.context()
      expect(ctx.getAssetPath('src/client/javascripts/application.js')).toBe(
        '/public/assets/application-Bg4qT4NN.js'
      )
    })
  })

  describe('getAssetPath function', () => {
    beforeEach(() => {
      mockNunjucksConfigure.mockReturnValue({ addFilter: vi.fn() })
    })

    test('Should return versioned asset path when asset exists in manifest', async () => {
      mockReadFileSync.mockReturnValue(
        JSON.stringify({
          'src/client/javascripts/application.js': {
            file: 'assets/application-Bg4qT4NN.js',
            name: 'application',
            src: 'src/client/javascripts/application.js',
            isEntry: true
          },
          'src/client/stylesheets/application.scss': {
            file: 'assets/applicationCss-hc2psTaB.css',
            name: 'applicationCss',
            src: 'src/client/stylesheets/application.scss',
            isEntry: true
          }
        })
      )

      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const { getAssetPath } = viewPlugin.options.context()

      expect(getAssetPath('src/client/javascripts/application.js')).toBe(
        '/public/assets/application-Bg4qT4NN.js'
      )
      expect(getAssetPath('src/client/stylesheets/application.scss')).toBe(
        '/public/assets/applicationCss-hc2psTaB.css'
      )
    })

    test('Should return original asset path when asset does not exist in manifest', async () => {
      mockReadFileSync.mockReturnValue(
        JSON.stringify({
          'src/client/javascripts/application.js': {
            file: 'assets/application-Bg4qT4NN.js',
            name: 'application',
            src: 'src/client/javascripts/application.js',
            isEntry: true
          }
        })
      )

      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')
      const { getAssetPath } = viewPlugin.options.context()

      expect(getAssetPath('src/client/images/unknown-asset.png')).toBe(
        '/public/src/client/images/unknown-asset.png'
      )
    })

    test('Should handle empty manifest', async () => {
      mockReadFileSync.mockReturnValue(JSON.stringify({}))

      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')
      const { getAssetPath } = viewPlugin.options.context()

      expect(getAssetPath('src/client/javascripts/any-asset.js')).toBe(
        '/public/src/client/javascripts/any-asset.js'
      )
    })

    test('Should return versioned path for defra-logo image', async () => {
      mockReadFileSync.mockReturnValue(
        JSON.stringify({
          'src/client/images/defra-logo.svg': {
            file: 'assets/defra-logo-abc123def.svg',
            src: 'src/client/images/defra-logo.svg'
          }
        })
      )

      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')
      const { getAssetPath } = viewPlugin.options.context()

      expect(getAssetPath('src/client/images/defra-logo.svg')).toBe(
        '/public/assets/defra-logo-abc123def.svg'
      )
    })

    test('Should support backwards compatibility with string manifest values', async () => {
      mockReadFileSync.mockReturnValue(
        JSON.stringify({
          'application.js': 'javascripts/application.abc123.js'
        })
      )

      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')
      const { getAssetPath } = viewPlugin.options.context()

      expect(getAssetPath('application.js')).toBe(
        '/public/javascripts/application.abc123.js'
      )
    })
  })

  describe('Context from the request', () => {
    beforeEach(() => {
      mockReadFileSync.mockReturnValue(JSON.stringify({}))
      mockNunjucksConfigure.mockReturnValue({ addFilter: vi.fn() })
    })

    test('carries the page and its query on', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const ctx = viewPlugin.options.context({
        path: '/guides',
        url: { pathname: '/guides', search: '?audience=farmer' },
        query: { audience: 'farmer', cookieAction: 'accept' }
      })

      expect(ctx.currentPath).toBe('/guides')
      expect(ctx.currentUrl).toBe('/guides?audience=farmer')
      expect(ctx.cookieAction).toBe('accept')
    })

    test('has no page when there is no request', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const ctx = viewPlugin.options.context()

      expect(ctx.currentUrl).toBeNull()
      expect(ctx.cookieAction).toBeNull()
    })

    test('passes on the CSRF token', async () => {
      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const ctx = viewPlugin.options.context({ plugins: { crumb: 'token-1' } })

      expect(ctx.crumb).toBe('token-1')
      expect(ctx.crumbKey).toBe('csrfToken')
    })
  })

  describe('Missing manifest', () => {
    beforeEach(() => {
      mockExistsSync.mockReturnValue(false)
      mockNunjucksConfigure.mockReturnValue({ addFilter: vi.fn() })
    })

    test('warns and carries on outside production', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      expect(warn).toHaveBeenCalledWith(expect.stringContaining('Vite manifest file not found'))
      expect(mockReadFileSync).not.toHaveBeenCalled()
      expect(viewPlugin.options.context().getAssetPath('app.js')).toBe('/public/app.js')

      warn.mockRestore()
    })

    test('fails in production', async () => {
      const { config } = await import('../../../../src/config/config.js')
      config.set('env', 'production')

      await expect(import('../../../../src/server/plugins/views.js')).rejects.toThrow('Vite manifest file not found')
    })
  })

  describe('Template filters', () => {
    const csrfContext = { crumb: 'token-1', crumbKey: 'csrfToken' }
    const pin = {
      guideId: 'g1',
      section: 'intro',
      anchor: 'intro',
      returnTo: '/guides/g1',
      pinned: null
    }

    function formOf (html) {
      return new JSDOM(html).window.document
    }

    async function filterNamed (name) {
      mockReadFileSync.mockReturnValue(JSON.stringify({}))
      mockNunjucksConfigure.mockReturnValue({ addFilter: mockAddFilter })

      await import('../../../../src/server/plugins/views.js')

      return mockAddFilter.mock.calls.find(call => call[0] === name)[1]
    }

    test('jsonScript escapes less-than', async () => {
      const jsonScript = await filterNamed('jsonScript')

      const result = jsonScript({ text: '</script>' })

      expect(result.safe).not.toContain('<')
      expect(JSON.parse(result.safe).text).toBe('</script>')
    })

    test('markdownFallback renders markdown', async () => {
      const markdownFallback = await filterNamed('markdownFallback')

      const result = markdownFallback.call({ ctx: {} }, '# Title', ['title'])

      expect(result.safe).toContain('<h1 id="title">Title</h1>')
    })

    test('markdownFallback sends the token with its pin forms', async () => {
      const markdownFallback = await filterNamed('markdownFallback')

      const result = markdownFallback.call({ ctx: csrfContext }, '# Title', ['title'], [{ href: '/b', bookmarkedTo: null, pin }])

      const token = formOf(result.safe).querySelector('input[name="csrfToken"]')

      expect(token).toHaveValue('token-1')
    })

    test('markdownFallback sends no token without one', async () => {
      const markdownFallback = await filterNamed('markdownFallback')

      const result = markdownFallback.call({ ctx: {} }, '# Title', ['title'], [{ href: '/b', bookmarkedTo: null, pin }])

      expect(formOf(result.safe).querySelector('input[name="csrfToken"]')).toBeNull()
    })

    test('headingControls sends the token with the pin form', async () => {
      const headingControls = await filterNamed('headingControls')

      const result = headingControls.call({ ctx: csrfContext }, { href: '/b', bookmarkedTo: null, pin }, 'Intro')

      const document = formOf(result.safe)

      expect(document.querySelector('input[name="csrfToken"]')).toHaveValue('token-1')
      expect(document.querySelector('a[href="/b"]')).toBeInTheDocument()
    })

    test('headingControls sends no token without one', async () => {
      const headingControls = await filterNamed('headingControls')

      const result = headingControls.call({ ctx: {} }, { href: '/b', bookmarkedTo: null, pin }, 'Intro')

      expect(formOf(result.safe).querySelector('input[name="csrfToken"]')).toBeNull()
    })

    test('bookmarkedTo names the cases', async () => {
      const bookmarkedTo = await filterNamed('bookmarkedTo')

      const result = bookmarkedTo({ href: '/b', bookmarkedTo: 'Case W1234567' })

      expect(result.safe).toContain('Case W1234567')
    })
  })

  describe('Template compilation', () => {
    beforeEach(() => {
      mockReadFileSync.mockReturnValue(JSON.stringify({}))
      mockNunjucksConfigure.mockReturnValue({ addFilter: vi.fn() })
    })

    test('Should compile templates with nunjucks environment', async () => {
      const mockTemplate = { render: vi.fn().mockReturnValue('<html></html>') }
      mockNunjucksCompile.mockReturnValue(mockTemplate)

      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const { compile } = viewPlugin.options.engines.njk

      const mockEnvironment = {}
      const compiledTemplate = compile('<html>{{ title }}</html>', {
        environment: mockEnvironment
      })

      expect(mockNunjucksCompile).toHaveBeenCalledWith(
        '<html>{{ title }}</html>',
        mockEnvironment
      )
      expect(compiledTemplate).toBeInstanceOf(Function)
    })

    test('Should render compiled template with context', async () => {
      const mockTemplate = {
        render: vi.fn().mockReturnValue('<html>Test</html>')
      }
      mockNunjucksCompile.mockReturnValue(mockTemplate)

      const { viewPlugin } = await import('../../../../src/server/plugins/views.js')

      const { compile } = viewPlugin.options.engines.njk

      const compiledTemplate = compile('<html>{{ title }}</html>', {
        environment: {}
      })
      const result = compiledTemplate({ title: 'Test' })

      expect(mockTemplate.render).toHaveBeenCalledWith({ title: 'Test' })
      expect(result).toBe('<html>Test</html>')
    })
  })
})
