import { countMetric, durationMetric } from '../../../src/infra/metrics.js'

/**
 * The metric CDP's library wrote, as CloudWatch reads it. vitest.setup.js
 * sets AWS_EMF_ENVIRONMENT=Local, so it is written to the console.
 *
 * @returns {Promise<Object>}
 */
async function written () {
  await vi.waitFor(() => expect(console.log).toHaveBeenCalledOnce())

  return JSON.parse(console.log.mock.calls[0][0])
}

describe('metrics', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    console.log.mockRestore()
  })

  test('counts one use, by its dimensions', async () => {
    countMetric('PinAdded', { Target: 'section' })

    const metric = await written()

    expect(metric.PinAdded).toBe(1)
    expect(metric.Target).toBe('section')
    expect(metric._aws.CloudWatchMetrics[0]).toMatchObject({
      Dimensions: [['Target']],
      Metrics: [{ Name: 'PinAdded', Unit: 'Count' }]
    })
  })

  test('records a duration in whole milliseconds, by its dimensions', async () => {
    durationMetric('GuidePageDuration', 41.6, { Format: 'stepper' })

    const metric = await written()

    expect(metric.GuidePageDuration).toBe(42)
    expect(metric.Format).toBe('stepper')
    expect(metric._aws.CloudWatchMetrics[0]).toMatchObject({
      Dimensions: [['Format']],
      Metrics: [{ Name: 'GuidePageDuration', Unit: 'Milliseconds' }]
    })
  })
})
