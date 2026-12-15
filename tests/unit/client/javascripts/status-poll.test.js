// @vitest-environment jsdom
import { initPolling } from '../../../../src/client/javascripts/status-poll.js'

/**
 * Make the next status requests answer with the state given.
 *
 * @param {Object} state - As the status endpoint sends it
 */
function answerStatus (state) {
  window.fetch.mockResolvedValue({ ok: true, json: async () => state })
}

describe('initPolling', () => {
  let timeout

  beforeEach(() => {
    vi.useFakeTimers()
    document.body.innerHTML = `
      <div data-poll-url="/status">
        <p data-progress-label>Scanning for viruses</p>
        <p data-progress-waiting><a href="/processing">check progress</a></p>
        <p data-progress-complete hidden><a href="/next">Continue</a></p>
      </div>`
    // Stands in for the request's time running out, which the browser keeps itself.
    timeout = new AbortController()
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeout.signal)
    vi.stubGlobal('fetch', vi.fn((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason))
    })))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  test('gives up a status request that has not answered in 3 seconds, and polls again', async () => {
    initPolling()
    await vi.advanceTimersByTimeAsync(1000)

    expect(window.fetch).toHaveBeenCalledTimes(1)
    expect(AbortSignal.timeout).toHaveBeenCalledWith(3000)
    expect(window.fetch.mock.calls[0][1].signal).toBe(timeout.signal)

    timeout.abort()
    await vi.advanceTimersByTimeAsync(5000)

    expect(window.fetch).toHaveBeenCalledTimes(2)
  })

  test('shows the link to continue in place of the waiting text once the status is complete', async () => {
    answerStatus({ percentage: 100, label: 'File scanned successfully', isComplete: true, isError: false })

    initPolling()
    await vi.advanceTimersByTimeAsync(1000)

    expect(document.querySelector('[data-progress-label]')).toHaveTextContent('File scanned successfully')
    expect(document.querySelector('[data-progress-complete]')).toBeVisible()
    expect(document.querySelector('[data-progress-waiting]')).not.toBeVisible()
  })

  test('stays on the page once the status is complete, and stops polling', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { assign })
    answerStatus({ percentage: 100, label: 'File scanned successfully', isComplete: true, isError: false })

    initPolling()
    await vi.advanceTimersByTimeAsync(1000)
    await vi.advanceTimersByTimeAsync(60000)

    expect(assign).not.toHaveBeenCalled()
    expect(window.fetch).toHaveBeenCalledTimes(1)
  })

  test('hides the waiting text and stops polling when the status is an error', async () => {
    answerStatus({ percentage: 50, label: 'File rejected', message: 'The selected file contains a virus', isComplete: false, isError: true })

    initPolling()
    await vi.advanceTimersByTimeAsync(1000)
    await vi.advanceTimersByTimeAsync(60000)

    expect(document.querySelector('[data-progress-label]')).toHaveTextContent('File rejected')
    expect(document.querySelector('[data-progress-waiting]')).not.toBeVisible()
    expect(document.querySelector('[data-progress-complete]')).not.toBeVisible()
    expect(window.fetch).toHaveBeenCalledTimes(1)
  })
})
