import { constants as statusCodes } from 'node:http2'

import { createServer } from '../../../../src/server/server.js'
import { pageOf } from '../../helpers/page.js'

const ICON_LINKS = 'link[rel="icon"], link[rel="mask-icon"], link[rel="apple-touch-icon"]'

describe('head icons', () => {
  let server
  let document

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()

    const { payload } = await server.inject({ method: 'GET', url: '/cookies' })

    document = pageOf(payload).document
  })

  afterAll(async () => {
    await server?.stop({ timeout: 0 })
  })

  test('every icon is served', async () => {
    const hrefs = [...document.querySelectorAll(ICON_LINKS)]
      .map(link => link.getAttribute('href'))

    const responses = await Promise.all(hrefs.map(url => server.inject({ method: 'GET', url })))

    expect(hrefs).toHaveLength(4)
    expect(responses.map(response => response.statusCode))
      .toEqual(hrefs.map(() => statusCodes.HTTP_STATUS_OK))
  })

  test('no manifest', () => {
    expect(document.querySelector('link[rel="manifest"]')).toBeNull()
  })
})
