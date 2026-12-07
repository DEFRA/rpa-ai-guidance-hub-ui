import { constants as statusCodes } from 'node:http2'

import { CSRF_NAME } from '../../../src/constants/csrf.js'
import { createServer } from '../../../src/server/server.js'
import { crumbCookieOf, crumbOf, crumbsOf, postWithCrumb } from '../helpers/crumb.js'
import { loginAsDevUser } from '../helpers/login.js'
import { pageOf } from '../helpers/page.js'

const KEY = CSRF_NAME
const BANNER_URL = '/cookies/accept'

describe('crumb', () => {
  let server
  let cookie

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
    cookie = await crumbCookieOf(server)
  })

  afterAll(async () => {
    await server?.stop({ timeout: 0 })
  })

  function post (payload, headers = { cookie }) {
    return server.inject({
      method: 'POST',
      url: BANNER_URL,
      headers,
      payload
    })
  }

  test('sets the cookie on a page', () => {
    expect(cookie).toMatch(new RegExp(`^${KEY}=.+`))
  })

  test('sets the cookie as SameSite=Strict', async () => {
    const { headers } = await server.inject({ method: 'GET', url: '/cookies' })
    const crumb = headers['set-cookie'].find((each) => each.startsWith(`${KEY}=`))

    expect(crumb).toMatch(/SameSite=Strict/i)
  })

  test('rejects a post with no token', async () => {
    const response = await post({ returnUrl: '/' })

    expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_FORBIDDEN)
  })

  test('rejects a post with the wrong token', async () => {
    const response = await post({ [KEY]: 'not-the-token', returnUrl: '/' })

    expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_FORBIDDEN)
  })

  test('rejects a token with no cookie', async () => {
    const token = crumbOf(cookie)
    const response = await post({ [KEY]: token, returnUrl: '/' }, {})

    expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_FORBIDDEN)
  })

  test('accepts a post with the token', async () => {
    const token = crumbOf(cookie)
    const response = await post({ [KEY]: token, returnUrl: '/' })

    expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
  })

  test.each([
    ['a form', { [KEY]: 'not-the-token', returnUrl: '/' }],
    ['encoded', `${KEY}=not-the-token&returnUrl=%2F`]
  ])('keeps the token a test posts, %s', async (_name, payload) => {
    const response = await postWithCrumb(server, { url: BANNER_URL, headers: { cookie }, payload })

    expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_FORBIDDEN)
  })

  test('rejects a signed-in post with no token', async () => {
    const signedIn = await loginAsDevUser(server)
    const response = await server.inject({
      method: 'POST',
      url: '/side-nav/toggle',
      headers: { cookie: signedIn },
      payload: {}
    })

    expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_FORBIDDEN)
  })

  test('puts the token in the cookies page forms', async () => {
    const signedIn = await loginAsDevUser(server)
    const { payload } = await server.inject({
      method: 'GET',
      url: '/cookies',
      headers: { cookie: signedIn }
    })

    expect(crumbsOf(pageOf(payload).document)).toEqual(new Set([crumbOf(signedIn)]))
  })

  test('puts the token in the page for scripts', async () => {
    const signedIn = await loginAsDevUser(server)
    const { payload } = await server.inject({
      method: 'GET',
      url: '/cookies',
      headers: { cookie: signedIn }
    })
    const meta = pageOf(payload).document.querySelector('meta[name="csrf-token"]')

    expect(meta).toHaveAttribute('data-field', KEY)
    expect(meta.content).toBe(crumbOf(signedIn))
  })
})

describe('crumb with the Entra provider', () => {
  let server

  beforeAll(async () => {
    vi.stubEnv('AUTH_PROVIDER', 'entra')
    vi.resetModules()

    const { createServer: createWithEntra } = await import(
      '../../../src/server/server.js'
    )
    server = await createWithEntra()
    await server.initialize()
  })

  afterAll(async () => {
    await server?.stop({ timeout: 0 })
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  test('lets Entra post its callback with no token', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/login/callback',
      payload: {}
    })

    expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_UNAUTHORIZED)
  })
})
