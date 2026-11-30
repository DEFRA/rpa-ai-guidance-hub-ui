import { setTimeout as wait } from 'node:timers/promises'

import Boom from '@hapi/boom'
import Hapi from '@hapi/hapi'

import { METRICS } from '../../../../src/constants/metrics.js'
import { durationMetric } from '../../../../src/infra/metrics.js'
import { guideTiming } from '../../../../src/server/plugins/guide-timing.js'

// seam: metrics leave the process, so assert what is asked for
vi.mock('../../../../src/infra/metrics.js')

const FETCH_MS = 5

// Longer than the fetch, so the page's own work takes some time too.
const HANDLER_MS = 20

/**
 * A guide's page as the guide controller leaves it: its times on
 * `request.app`, then the page, or an error.
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {Promise<string>}
 */
async function servedGuide (request) {
  request.app.guideTiming = { fetchMs: FETCH_MS, format: 'stepper' }

  await wait(HANDLER_MS)

  if (request.query.missing) {
    throw Boom.notFound()
  }

  return 'the guide'
}

/**
 * The durations recorded, by name.
 *
 * @returns {Map<string, {ms: number, dimensions: Object|undefined}>}
 */
function recorded () {
  return new Map(durationMetric.mock.calls.map(call => [call[0], { ms: call[1], dimensions: call[2] }]))
}

describe('guideTiming', () => {
  let server

  /**
   * Asks for the page, and waits for the response to be finished, when the
   * times are recorded.
   *
   * @param {string} url
   */
  async function inject (url) {
    const finished = server.events.once('response')

    await server.inject({ method: 'GET', url })

    await finished
  }

  beforeAll(async () => {
    server = Hapi.server()

    await server.register(guideTiming)

    server.route([
      { method: 'GET', path: '/guide', handler: servedGuide },
      { method: 'GET', path: '/other', handler: () => 'not a guide' }
    ])

    await server.initialize()
  })

  afterAll(async () => {
    await server.stop()
  })

  test('records the page\'s whole time and the guide\'s format', async () => {
    await inject('/guide')

    const page = recorded().get(METRICS.GUIDE_PAGE_DURATION)

    expect(page.ms).toBeGreaterThanOrEqual(HANDLER_MS)
    expect(page.dimensions).toEqual({ Format: 'stepper' })
  })

  test('records the reading time the handler measured', async () => {
    await inject('/guide')

    expect(durationMetric).toHaveBeenCalledWith(METRICS.GUIDE_CONTENT_FETCH_DURATION, FETCH_MS)
  })

  test('records the rest of the page\'s time as its rendering, in the guide\'s format', async () => {
    await inject('/guide')

    const times = recorded()
    const render = times.get(METRICS.GUIDE_RENDER_DURATION)

    expect(render.ms + FETCH_MS).toBe(times.get(METRICS.GUIDE_PAGE_DURATION).ms)
    expect(render.dimensions).toEqual({ Format: 'stepper' })
  })

  test('records nothing for a guide that could not be shown', async () => {
    await inject('/guide?missing=yes')

    expect(durationMetric).not.toHaveBeenCalled()
  })

  test('records nothing for a page that is not a guide', async () => {
    await inject('/other')

    expect(durationMetric).not.toHaveBeenCalled()
  })
})
