import { constants as statusCodes } from 'node:http2'

import { vi } from 'vitest'

import hapi from '@hapi/hapi'

describe('#startServer', () => {
  let createServerSpy
  let hapiServerSpy
  let serverImport

  beforeAll(async () => {
    vi.stubEnv('PORT', '3097')

    serverImport = await import('../../../src/server/server.js')

    createServerSpy = vi.spyOn(serverImport, 'createServer')
    hapiServerSpy = vi.spyOn(hapi, 'server')
  })

  afterAll(() => {
    vi.unstubAllEnvs()
  })

  describe('When server starts', () => {
    let server

    afterAll(async () => {
      await server?.stop({ timeout: 0 })
    })

    test('Should start up server as expected', async () => {
      server = await serverImport.createServer()
      await serverImport.startServer(server)

      expect(createServerSpy).toHaveBeenCalled()
      expect(hapiServerSpy).toHaveBeenCalled()

      const { result, statusCode } = await server.inject({
        method: 'GET',
        url: '/health'
      })

      expect(result).toEqual({ message: 'success' })
      expect(statusCode).toBe(statusCodes.HTTP_STATUS_OK)
    })
  })

  describe('When server start fails', () => {
    test('Should log failed startup message', async () => {
      createServerSpy.mockRejectedValue(new Error('Server failed to start'))

      await expect(serverImport.createServer()).rejects.toThrow(
        'Server failed to start'
      )
    })
  })

  describe('Session cache lifetimes', () => {
    let server

    beforeAll(async () => {
      vi.stubEnv('SESSION_CACHE_TTL', '1000')
      vi.stubEnv('SESSION_AUTH_CACHE_TTL', '3000')
      vi.resetModules()
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })

      const { createServer } = await import('../../../src/server/server.js')
      server = await createServer()

      server.route({
        method: 'GET',
        path: '/test-form-set',
        options: { auth: false },
        handler: (request) => {
          request.yar.set('draft', 'kept')
          return 'ok'
        }
      })
      server.route({
        method: 'GET',
        path: '/test-form-get',
        options: { auth: false },
        handler: (request) => request.yar.get('draft') ?? 'gone'
      })

      await server.initialize()
    })

    afterAll(async () => {
      vi.useRealTimers()
      vi.unstubAllEnvs()
      vi.resetModules()
      await server?.stop({ timeout: 0 })
    })

    test('Auth outlives form data', async () => {
      await server.app.cache.set('user', { token: 'abc' })
      const setResponse = await server.inject({ method: 'GET', url: '/test-form-set' })
      const cookie = setResponse.headers['set-cookie']
        .map((header) => header.split(';')[0])
        .join('; ')
      const readForm = () => server.inject({ method: 'GET', url: '/test-form-get', headers: { cookie } })

      expect((await readForm()).payload).toBe('kept')

      await vi.advanceTimersByTimeAsync(1500)

      expect((await readForm()).payload).toBe('gone')
      expect(await server.app.cache.get('user')).toEqual({ token: 'abc' })

      await vi.advanceTimersByTimeAsync(2000)

      expect(await server.app.cache.get('user')).toBeNull()
    })
  })
})
