import { redactResponse } from '../../../../../src/infra/logging/utils/redact-response.js'

const RES = {
  statusCode: 302,
  headers: {
    location: '/guides/g-1?q=Jo%20Bloggs#top',
    'content-type': 'text/html',
    'set-cookie': ['sid=1']
  }
}

describe('#redactResponse', () => {
  test('drops the query from a location', () => {
    expect(redactResponse(RES).headers.location).toBe('/guides/g-1')
  })

  test('keeps the origin of an absolute location', () => {
    const res = { headers: { location: 'https://user:pass@hub.test/hub?q=Jo' } }

    expect(redactResponse(res).headers.location).toBe('https://hub.test/hub')
  })

  test.each([
    '//user:pass@hub.test/hub?q=Jo',
    '/\\user:pass@hub.test/hub?q=Jo'
  ])('drops the host of %s', (location) => {
    const res = { headers: { location } }

    expect(redactResponse(res).headers.location).toBe('/hub')
  })

  test('drops a location that is not a URL', () => {
    const res = { headers: { location: 'my name is Jo Bloggs' } }

    expect(redactResponse(res).headers).toEqual({})
  })

  test('keeps only the headers allowed', () => {
    expect(Object.keys(redactResponse(RES).headers)).toEqual(['content-type', 'location'])
  })

  test('keeps the status code', () => {
    expect(redactResponse(RES).statusCode).toBe(302)
  })

  test('copes with no headers', () => {
    expect(redactResponse({ statusCode: 200 })).toEqual({ statusCode: 200 })
  })

  test('leaves the response as it was', () => {
    redactResponse(RES)

    expect(RES.headers.location).toBe('/guides/g-1?q=Jo%20Bloggs#top')
  })
})
