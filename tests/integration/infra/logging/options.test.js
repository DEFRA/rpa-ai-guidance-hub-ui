import { Writable } from 'node:stream'

import { ecsFormat } from '@elastic/ecs-pino-format'
import Hapi from '@hapi/hapi'
import HapiPino from 'hapi-pino'

import { options } from '../../../../src/infra/logging/options.js'

const WORDS = 'Jo Bloggs 07700900123'

let server
let lines

beforeEach(async () => {
  lines = []

  const stream = new Writable({
    write (chunk, encoding, callback) {
      lines.push(chunk.toString())
      callback()
    }
  })

  server = Hapi.server()

  await server.register({
    plugin: HapiPino,
    options: { ...options, transport: undefined, ...ecsFormat(), enabled: true, level: 'info', stream }
  })

  server.route({
    method: 'GET',
    path: '/hub',
    handler: (request) => {
      request.logger.info('from the handler')

      return 'ok'
    }
  })

  server.route({
    method: 'POST',
    path: '/reading-width',
    handler: (request, h) => h.redirect(`/guides/g-1?q=${encodeURIComponent(WORDS)}`)
  })
})

afterEach(async () => {
  await server.stop()
})

describe('logger options', () => {
  test('keep search words out of every line', async () => {
    await server.inject({
      url: `/hub?q=${encodeURIComponent(WORDS)}`,
      headers: { referer: `http://hub.test/guides/g-1?q=${encodeURIComponent(WORDS)}` }
    })

    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join('')).not.toContain('Bloggs')
    expect(lines.join('')).not.toContain('07700900123')
  })

  test('keep search words in a redirect out of every line', async () => {
    await server.inject({ method: 'POST', url: '/reading-width' })

    expect(lines.join('')).toContain('/guides/g-1')
    expect(lines.join('')).not.toContain('Bloggs')
  })

  test('keep the trace id', async () => {
    await server.inject({ url: '/hub', headers: { 'x-cdp-request-id': 'trace-1' } })

    expect(lines.join('')).toContain('trace-1')
  })
})
