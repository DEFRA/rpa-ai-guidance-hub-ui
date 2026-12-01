import { afterEach, describe, expect, test, vi } from 'vitest'

const PERF_TEST_VALUE = 'perf-test-value-at-least-32-characters'

async function loadModule (options) {
  vi.stubEnv('CDP_ENVIRONMENT', options.environment)
  vi.stubEnv('PERF_TEST_SIGN_IN_SECRET', options.configured)
  vi.resetModules()

  return import('../../../../../src/server/plugins/auth/perf-test-sign-in.js')
}

function requestWith (header) {
  const headers = header === undefined
    ? {}
    : { 'x-perf-test-sign-in-secret': header }

  return { headers }
}

describe('#perfTestSignIn', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  describe('#perfTestSignInEnabled', () => {
    test('on for perf-test', async () => {
      const module = await loadModule({
        environment: 'perf-test',
        configured: PERF_TEST_VALUE
      })

      expect(module.perfTestSignInEnabled()).toBe(true)
    })

    test('off without the secret', async () => {
      const module = await loadModule({
        environment: 'perf-test',
        configured: undefined
      })

      expect(module.perfTestSignInEnabled()).toBe(false)
    })

    test('off outside perf-test', async () => {
      const module = await loadModule({
        environment: 'prod',
        configured: PERF_TEST_VALUE
      })

      expect(module.perfTestSignInEnabled()).toBe(false)
    })
  })

  describe('#hasPerfTestSecret', () => {
    test('right header', async () => {
      const module = await loadModule({
        environment: 'perf-test',
        configured: PERF_TEST_VALUE
      })

      expect(module.hasPerfTestSecret(requestWith(PERF_TEST_VALUE))).toBe(true)
    })

    test.each([
      ['wrong', 'a-different-value-also-32-characters'],
      ['shorter', 'short'],
      ['longer', `${PERF_TEST_VALUE}-and-more`],
      ['empty', ''],
      ['missing', undefined]
    ])('%s header', async (_name, header) => {
      const module = await loadModule({
        environment: 'perf-test',
        configured: PERF_TEST_VALUE
      })

      expect(module.hasPerfTestSecret(requestWith(header))).toBe(false)
    })

    test('right header outside perf-test', async () => {
      const module = await loadModule({
        environment: 'prod',
        configured: PERF_TEST_VALUE
      })

      expect(module.hasPerfTestSecret(requestWith(PERF_TEST_VALUE))).toBe(false)
    })
  })
})
