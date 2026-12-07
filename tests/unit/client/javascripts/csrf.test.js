// @vitest-environment jsdom
import { csrfField, withCsrf } from '../../../../src/client/javascripts/csrf.js'

function renderToken (content = 'a-token') {
  document.head.innerHTML = `<meta name="csrf-token" content="${content}" data-field="csrfToken">`
}

afterEach(() => {
  document.head.innerHTML = ''
})

describe('csrfField', () => {
  test('names the field and carries the token the page has', () => {
    renderToken()

    expect(csrfField()).toEqual({ name: 'csrfToken', value: 'a-token' })
  })

  test('is null when the page has none', () => {
    expect(csrfField()).toBeNull()
  })

  test('is null when the page\'s token is empty', () => {
    renderToken('')

    expect(csrfField()).toBeNull()
  })
})

describe('withCsrf', () => {
  test('adds the token to the body beside what it has', () => {
    renderToken()

    const body = withCsrf(new URLSearchParams({ width: '300' }))

    expect(Object.fromEntries(body)).toEqual({ width: '300', csrfToken: 'a-token' })
  })

  test('leaves the body as it was when the page has no token', () => {
    const body = withCsrf(new URLSearchParams({ width: '300' }))

    expect(Object.fromEntries(body)).toEqual({ width: '300' })
  })
})
