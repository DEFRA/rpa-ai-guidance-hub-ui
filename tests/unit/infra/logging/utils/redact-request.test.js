import { redactRequest } from '../../../../../src/infra/logging/utils/redact-request.js'

const REQ = {
  id: 'req-1',
  method: 'get',
  url: '/guides/g-1',
  query: { q: 'my name is Jo Bloggs', from: 'search' },
  headers: {
    host: 'hub.test',
    'user-agent': 'agent',
    'x-cdp-request-id': 'trace-1',
    referer: 'https://hub.test/hub?q=Jo+Bloggs#top',
    cookie: 'sid=1',
    authorization: 'Bearer token',
    'x-api-key': 'key'
  },
  remoteAddress: '127.0.0.1'
}

describe('#redactRequest', () => {
  test('hides every query value', () => {
    expect(redactRequest(REQ).query).toEqual({ q: '[REDACTED]', from: '[REDACTED]' })
  })

  test('drops the query from the referer', () => {
    expect(redactRequest(REQ).headers.referer).toBe('https://hub.test/hub')
  })

  test('drops credentials from the referer', () => {
    const req = { headers: { referer: 'https://user:pass@hub.test/hub?q=Jo' } }

    expect(redactRequest(req).headers.referer).toBe('https://hub.test/hub')
  })

  test('drops a referer that is not a URL', () => {
    const req = { headers: { referer: 'my name is Jo Bloggs' } }

    expect(redactRequest(req).headers).toEqual({})
  })

  test('drops a referer that is not a web page', () => {
    const req = { headers: { referer: 'android-app://com.google.android.gm' } }

    expect(redactRequest(req).headers).toEqual({})
  })

  test('keeps only the headers allowed', () => {
    expect(Object.keys(redactRequest(REQ).headers)).toEqual(['host', 'user-agent', 'x-cdp-request-id', 'referer'])
  })

  test('keeps the rest of the request', () => {
    expect(redactRequest(REQ)).toMatchObject({ id: 'req-1', method: 'get', remoteAddress: '127.0.0.1' })
  })

  test('copes with no query or headers', () => {
    expect(redactRequest({ id: 'req-1' })).toEqual({ id: 'req-1' })
  })

  test('leaves the request as it was', () => {
    redactRequest(REQ)

    expect(REQ.query.q).toBe('my name is Jo Bloggs')
  })
})
