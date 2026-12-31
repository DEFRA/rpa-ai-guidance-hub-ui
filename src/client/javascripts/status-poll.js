/**
 * Client polling for upload processing status.
 *
 * Periodically fetches the panel's `data-poll-url` and updates the progress
 * bar, label and messages until the server reports completion or an error,
 * or the poll has run for longer than the panel's `data-poll-limit-ms`, or
 * DEFAULT_POLL_LIMIT_MS without one. It waits `data-poll-interval-ms` between
 * requests, or DEFAULT_POLL_INTERVAL_MS without one. Uses chained `setTimeout` calls so
 * requests never overlap.
 *
 * A state can list the steps `passed` on the way to it. Those the page has not
 * reached are shown first, one at a time, so that quick work can be followed.
 *
 * The page never moves on by itself: once the server reports completion it
 * shows the panel's link, for the user to follow in their own time.
 */

import { MIME_TYPES } from '../../constants/mime-types.js'

const START_DELAY_MS = 1000
const DEFAULT_POLL_INTERVAL_MS = 5000
// How long each passed step is shown: as long as the bar takes to move.
const STEP_MS = 800
const DEFAULT_POLL_LIMIT_MS = 2 * 60 * 1000
// The polling limit is only checked between requests, so a request that hangs
// is given up after this, and polled again.
const REQUEST_TIMEOUT_MS = 3000

const ERROR_TITLE_PREFIX = 'Error: '
const ERROR_CLASS = 'app-progress--error'
const BAR_ERROR_CLASS = 'app-progress__bar--error'

/**
 * Selectors for the parts of the panel this script updates.
 */
const SELECTORS = {
  panel: '.app-progress',
  bar: '[data-progress-bar]',
  style: '[data-progress-style]',
  label: '[data-progress-label]',
  track: '[role="progressbar"]',
  intro: '[data-progress-intro]',
  error: '[data-progress-error]',
  errorSummary: '.govuk-error-summary',
  errorMessage: '[data-progress-error-message]',
  errorDetail: '[data-progress-error-detail]',
  waiting: '[data-progress-waiting]',
  retry: '[data-progress-retry]',
  uploadAgain: '[data-progress-upload-again]',
  problems: '[data-progress-problems]',
  complete: '[data-progress-complete]',
  timeout: '[data-progress-timeout]'
}

/**
 * Initialize polling for elements with a `data-poll-url` attribute.
 */
function initPolling () {
  const panels = document.querySelectorAll('[data-poll-url]')

  for (const panel of panels) {
    _setupPolling(panel)
  }
}

/**
 * Unless the server already reported a failure, start polling. The initial
 * percentage is rendered server-side via a nonce-authorized stylesheet, so
 * nothing to apply here.
 *
 * @param {HTMLElement} panel - Element carrying `data-poll-url`
 */
function _setupPolling (panel) {
  if (panel.querySelector(`.${ERROR_CLASS}`)) {
    return
  }

  const limit = Number(panel.dataset.pollLimitMs) || DEFAULT_POLL_LIMIT_MS
  const deadline = Date.now() + limit

  setTimeout(() => _poll(panel, deadline), START_DELAY_MS)
}

/**
 * Fetch the latest state once, render it, then decide whether to poll again.
 *
 * @param {HTMLElement} panel
 * @param {number} deadline - Epoch ms after which polling gives up
 */
async function _poll (panel, deadline) {
  const state = await _fetchState(panel.dataset.pollUrl)

  if (state) {
    await _showPassed(panel, state)
    _render(panel, state)
  }

  // Either way the panel now says so, and its link is the way on.
  if (state?.isComplete || state?.isError) {
    return
  }

  if (Date.now() >= deadline) {
    _show(panel, SELECTORS.timeout)
    _hide(panel, SELECTORS.waiting)
    return
  }

  const interval =
    Number(panel.dataset.pollIntervalMs) || DEFAULT_POLL_INTERVAL_MS

  setTimeout(() => _poll(panel, deadline), interval)
}

/**
 * @param {string} pollUrl
 * @returns {Promise<Object|null>} The state, or null when the request failed
 */
async function _fetchState (pollUrl) {
  try {
    const response = await fetch(pollUrl, {
      headers: { accept: MIME_TYPES.JSON },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    })

    return response.ok ? await response.json() : null
  } catch {
    return null
  }
}

/**
 * Show each step the page has yet to reach, in turn.
 *
 * @param {HTMLElement} panel
 * @param {{passed?: Array<{percentage: number, label: string}>}} state
 */
async function _showPassed (panel, state) {
  const track = panel.querySelector(SELECTORS.track)
  const shown = Number(track?.getAttribute('aria-valuenow'))
  const steps = (state.passed ?? []).filter((step) => step.percentage > shown)

  for (const step of steps) {
    _renderProgress(panel, { ...step, isError: false })
    await new Promise((resolve) => setTimeout(resolve, STEP_MS))
  }
}

/**
 * Update the panel to reflect a state returned by the poll endpoint.
 *
 * @param {HTMLElement} panel
 * @param {{percentage: number, label: string, message?: string|null, detail?: string|null, isComplete: boolean, isError: boolean, problemsUrl?: string|null, uploadAgain?: boolean}} state
 */
function _render (panel, state) {
  _renderProgress(panel, state)

  if (state.isError) {
    _renderError(panel, state)
  }

  if (state.isComplete) {
    _show(panel, SELECTORS.complete)
    _hide(panel, SELECTORS.waiting)
  }
}

/**
 * @param {HTMLElement} panel
 * @param {{percentage: number, label: string, isError: boolean}} state
 */
function _renderProgress (panel, state) {
  const bar = panel.querySelector(SELECTORS.bar)
  const label = panel.querySelector(SELECTORS.label)
  const track = panel.querySelector(SELECTORS.track)

  if (bar) {
    _setBarWidth(bar, state.percentage)
    bar.classList.toggle(BAR_ERROR_CLASS, state.isError)
  }

  if (track) {
    track.setAttribute('aria-valuenow', String(state.percentage))
  }

  // Left alone when unchanged, as screen readers may announce it again.
  if (label && label.textContent !== state.label) {
    label.textContent = state.label
  }

  panel.querySelector(SELECTORS.panel)?.classList.toggle(ERROR_CLASS, state.isError)
}

/**
 * Update the bar's width by setting a custom property on the matching rule
 * in the server-rendered, nonce-authorized stylesheet. The CSP here has no
 * `unsafe-inline` for style attributes, and a nonce only authorizes `<style>`
 * elements, not attribute or CSSOM writes to `bar.style` - so the width has
 * to be changed through that stylesheet's own rules instead.
 *
 * @param {HTMLElement} bar
 * @param {number} percentage
 */
function _setBarWidth (bar, percentage) {
  const rule = _findBarRule(bar)

  if (rule) {
    rule.style.setProperty('--progress-width', `${percentage}%`)
  }
}

/**
 * @param {HTMLElement} bar
 * @returns {CSSStyleRule|undefined}
 */
function _findBarRule (bar) {
  const sheet = document.querySelector(SELECTORS.style)?.sheet

  return [...(sheet?.cssRules ?? [])].find((rule) => rule.selectorText === `#${bar.id}`)
}

/**
 * @param {HTMLElement} panel
 * @param {{message?: string|null, detail?: string|null, problemsUrl?: string|null, uploadAgain?: boolean}} state
 */
function _renderError (panel, state) {
  const errorMessage = panel.querySelector(SELECTORS.errorMessage)

  if (errorMessage && state.message) {
    errorMessage.textContent = state.message
  }

  const errorDetail = panel.querySelector(SELECTORS.errorDetail)

  if (errorDetail) {
    if (state.detail) {
      errorDetail.textContent = state.detail
    }
    errorDetail.hidden = !state.detail
  }

  _hide(panel, SELECTORS.intro)
  _hide(panel, SELECTORS.waiting)
  _show(panel, _wayOnFrom(state))
  _show(panel, SELECTORS.error)

  if (!document.title.startsWith(ERROR_TITLE_PREFIX)) {
    document.title = `${ERROR_TITLE_PREFIX}${document.title}`
  }

  panel.querySelector(SELECTORS.errorSummary)?.focus()
}

/**
 * The one way on the panel offers from an error.
 *
 * @param {{problemsUrl?: string|null, uploadAgain?: boolean}} state
 * @returns {string} Its selector
 */
function _wayOnFrom (state) {
  if (state.problemsUrl) {
    return SELECTORS.problems
  }

  if (state.uploadAgain) {
    return SELECTORS.uploadAgain
  }

  return SELECTORS.retry
}

function _show (panel, selector) {
  const element = panel.querySelector(selector)

  if (element) {
    element.hidden = false
  }
}

function _hide (panel, selector) {
  const element = panel.querySelector(selector)

  if (element) {
    element.hidden = true
  }
}

export {
  initPolling
}
