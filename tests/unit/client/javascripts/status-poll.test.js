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

  describe('with steps passed since the last poll', () => {
    const label = () => document.querySelector('[data-progress-label]')

    beforeEach(() => {
      document.querySelector('[data-poll-url]').insertAdjacentHTML(
        'beforeend',
        '<div role="progressbar" aria-valuenow="50"></div>'
      )
      answerStatus({
        percentage: 100,
        label: 'Finished',
        passed: [
          { percentage: 25, label: '1 of 4 done' },
          { percentage: 50, label: 'Checking the manifest' },
          { percentage: 75, label: '3 of 4 done' },
          { percentage: 100, label: '4 of 4 done' }
        ],
        isComplete: true,
        isError: false
      })
    })

    test('shows those further on in turn', async () => {
      initPolling()
      await vi.advanceTimersByTimeAsync(1000)

      expect(label()).toHaveTextContent('3 of 4 done')
      expect(document.querySelector('[role="progressbar"]'))
        .toHaveAttribute('aria-valuenow', '75')

      await vi.advanceTimersByTimeAsync(800)

      expect(label()).toHaveTextContent('4 of 4 done')
      expect(document.querySelector('[data-progress-complete]'))
        .not.toBeVisible()

      await vi.advanceTimersByTimeAsync(800)

      expect(label()).toHaveTextContent('Finished')
      expect(document.querySelector('[data-progress-complete]')).toBeVisible()
    })
  })

  describe('while the status is unfinished', () => {
    const THREE_MINUTES_MS = 3 * 60 * 1000

    beforeEach(() => {
      document.querySelector('[data-poll-url]').insertAdjacentHTML(
        'beforeend',
        '<p data-progress-timeout hidden>This is taking a while</p>'
      )
      answerStatus({
        percentage: 50,
        label: 'Checking documents',
        isComplete: false,
        isError: false
      })
    })

    test('gives up after 2 minutes', async () => {
      initPolling()
      await vi.advanceTimersByTimeAsync(THREE_MINUTES_MS)

      expect(document.querySelector('[data-progress-timeout]')).toBeVisible()
    })

    test('polls every 5 seconds', async () => {
      initPolling()
      await vi.advanceTimersByTimeAsync(1000 + 5000)

      expect(window.fetch).toHaveBeenCalledTimes(2)
    })

    test('keeps to the interval on the page', async () => {
      document.querySelector('[data-poll-url]').dataset.pollIntervalMs = '1000'

      initPolling()
      await vi.advanceTimersByTimeAsync(1000 + 5000)

      expect(window.fetch).toHaveBeenCalledTimes(6)
    })

    test('leaves an unchanged label alone', async () => {
      const label = document.querySelector('[data-progress-label]')

      initPolling()
      await vi.advanceTimersByTimeAsync(1000)
      const text = label.firstChild
      await vi.advanceTimersByTimeAsync(5000)

      expect(label).toHaveTextContent('Checking documents')
      expect(label.firstChild).toBe(text)
    })

    test('keeps to the limit on the page', async () => {
      document.querySelector('[data-poll-url]').dataset.pollLimitMs = '240000'

      initPolling()
      await vi.advanceTimersByTimeAsync(THREE_MINUTES_MS)

      expect(document.querySelector('[data-progress-timeout]'))
        .not.toBeVisible()

      await vi.advanceTimersByTimeAsync(THREE_MINUTES_MS)

      expect(document.querySelector('[data-progress-timeout]')).toBeVisible()
    })
  })

  describe('when the page offers a retry', () => {
    beforeEach(() => {
      document.querySelector('[data-poll-url]').insertAdjacentHTML('beforeend', `
        <p data-progress-retry hidden><a href="/check">Go back to check your answers</a></p>`)
    })

    test('shows the retry for an error', async () => {
      answerStatus({ percentage: 50, label: 'Conversion failed', isComplete: false, isError: true })

      initPolling()
      await vi.advanceTimersByTimeAsync(1000)

      expect(document.querySelector('[data-progress-retry]')).toBeVisible()
    })

    test('links to what stopped it, and stays, for an error with a page of its own', async () => {
      const assign = vi.fn()
      vi.stubGlobal('location', { assign })
      document.querySelector('[data-poll-url]').insertAdjacentHTML('beforeend', `
        <span data-progress-problems hidden><a href="/problems">See what needs fixing</a></span>`)
      answerStatus({ percentage: 75, label: 'Document could not be converted', isComplete: false, isError: true, problemsUrl: '/problems' })

      initPolling()
      await vi.advanceTimersByTimeAsync(1000)
      await vi.advanceTimersByTimeAsync(60000)

      expect(document.querySelector('[data-progress-problems]')).toBeVisible()
      expect(document.querySelector('[data-progress-retry]')).not.toBeVisible()
      expect(assign).not.toHaveBeenCalled()
      expect(window.fetch).toHaveBeenCalledTimes(1)
    })

    test('offers only a new upload when the file cannot be used', async () => {
      document.querySelector('[data-poll-url]').insertAdjacentHTML('beforeend', `
        <div data-progress-upload-again hidden><a href="/upload">Upload your document again</a></div>`)
      answerStatus({ percentage: 50, label: 'Conversion failed', isComplete: false, isError: true, uploadAgain: true })

      initPolling()
      await vi.advanceTimersByTimeAsync(1000)

      expect(document.querySelector('[data-progress-upload-again]')).toBeVisible()
      expect(document.querySelector('[data-progress-retry]')).not.toBeVisible()
    })

    test('adds "Error: " to the page title', async () => {
      document.title = 'Document upload'
      answerStatus({ percentage: 50, label: 'File rejected', isComplete: false, isError: true })

      initPolling()
      await vi.advanceTimersByTimeAsync(1000)

      expect(document.title).toBe('Error: Document upload')
    })

    test('does not link to a problems page for an error without one', async () => {
      document.querySelector('[data-poll-url]').insertAdjacentHTML('beforeend', `
        <span data-progress-problems hidden><a href="/problems">See what needs fixing</a></span>`)
      answerStatus({ percentage: 50, label: 'Conversion failed', isComplete: false, isError: true })

      initPolling()
      await vi.advanceTimersByTimeAsync(1000)

      expect(document.querySelector('[data-progress-problems]')).not.toBeVisible()
    })
  })
})
