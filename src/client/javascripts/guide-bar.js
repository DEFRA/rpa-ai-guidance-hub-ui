/**
 * @module The bar that repeats a guide's title at the top of the window, so a
 * reader with several guides open can see which one they are in. It shows once
 * the title has scrolled out of sight and the reader scrolls back up, and for
 * a moment when they return to the tab. Without JavaScript it never shows.
 */

const SHOWN_CLASS = 'app-guide-bar--shown'

// A scroll of this many pixels or fewer changes nothing, so a small one back
// and forth does not make the bar flicker.
const SMALL_SCROLL = 10

// The bar's height, for the styles that keep what the browser scrolls to clear
// of it (_app-guide-bar.scss).
const HEIGHT_PROPERTY = '--app-guide-bar-height'

// How long the bar shows for when the reader returns to the tab.
const RETURN_MS = 3000

const UP = -1
const DOWN = 1
const NEITHER = 0

/**
 * Tells which way the reader is scrolling, small scrolls left out.
 *
 * @private
 * @param {number} start - How far down the page they are
 * @returns {{follow: (position: number) => number, settle: (position: number) => void}}
 *   `follow` takes where they are now and answers UP, DOWN, or NEITHER until
 *   they have scrolled far enough to tell; `settle` starts again from there
 */
function _scrollDirection (start) {
  let direction = NEITHER
  // The furthest up and down they have been since they last turned, which
  // turning back is measured from.
  let highest = start
  let lowest = start

  function turn (to, position) {
    direction = to
    highest = position
    lowest = position
  }

  return {
    follow (position) {
      highest = Math.min(highest, position)
      lowest = Math.max(lowest, position)

      if (direction !== UP && lowest - position > SMALL_SCROLL) {
        turn(UP, position)
      }
      if (direction !== DOWN && position - highest > SMALL_SCROLL) {
        turn(DOWN, position)
      }

      return direction
    },
    settle (position) {
      turn(NEITHER, position)
    }
  }
}

/**
 * Whether the bar would cover what has keyboard focus (WCAG 2.4.11). The
 * browser scrolls the page clear of the bar, but the contents pane stays where
 * it is as the page scrolls, so what is at its top cannot move clear.
 *
 * @private
 * @param {HTMLElement} bar - Has no height, and is where the panel shows
 * @param {HTMLElement} panel - The part that shows
 * @returns {boolean}
 */
function _coversFocus (bar, panel) {
  const focused = document.activeElement

  if (!focused?.matches(':focus-visible')) {
    return false
  }

  const place = bar.getBoundingClientRect()
  const box = focused.getBoundingClientRect()

  return box.bottom > place.top && box.top < place.top + panel.offsetHeight &&
    box.right > place.left && box.left < place.right
}

/**
 * @private
 * @param {HTMLElement} bar
 * @param {HTMLElement} panel
 * @returns {{show: () => void, showBriefly: () => void, hide: () => void}}
 *   `show` and `showBriefly` hide the bar instead while it would cover what
 *   has focus
 */
function _visibility (bar, panel) {
  let timer = null

  function hide () {
    window.clearTimeout(timer)
    bar.classList.remove(SHOWN_CLASS)
  }

  function show () {
    window.clearTimeout(timer)
    bar.classList.toggle(SHOWN_CLASS, !_coversFocus(bar, panel))
  }

  function showBriefly () {
    show()
    timer = window.setTimeout(hide, RETURN_MS)
  }

  return { show, showBriefly, hide }
}

/**
 * Tells the styles the bar's height, now and whenever it changes: with the
 * reader's text size, the bar grows as its tags wrap, and in a narrow window
 * there is none.
 *
 * @private
 * @param {HTMLElement} panel
 * @returns {void}
 */
function _shareHeight (panel) {
  function share () {
    document.documentElement.style.setProperty(HEIGHT_PROPERTY, `${panel.offsetHeight}px`)
  }

  share()
  new window.ResizeObserver(share).observe(panel)
}

/**
 * Shows and hides the bar that repeats a guide's title, if the page has one.
 *
 * @returns {void}
 */
function initGuideBar () {
  const bar = document.querySelector('[data-guide-bar]')
  const title = document.querySelector('[data-guide-title]')

  if (!bar || !title) {
    return
  }

  const panel = bar.querySelector('[data-guide-bar-panel]')
  const { show, showBriefly, hide } = _visibility(bar, panel)
  const scrolling = _scrollDirection(window.scrollY)
  let ticking = false

  _shareHeight(panel)

  function isPastTitle () {
    return title.getBoundingClientRect().bottom <= 0
  }

  function update () {
    ticking = false

    if (!isPastTitle()) {
      scrolling.settle(window.scrollY)
      hide()
      return
    }

    const direction = scrolling.follow(window.scrollY)

    // Neither, after too small a scroll to tell, leaves the bar as it is.
    if (direction === UP) {
      show()
    }
    if (direction === DOWN) {
      hide()
    }
  }

  window.addEventListener('scroll', () => {
    if (!ticking) {
      ticking = true
      window.requestAnimationFrame(update)
    }
  }, { passive: true })

  // Once the browser has scrolled to what took focus.
  document.addEventListener('focusin', () => {
    window.requestAnimationFrame(() => {
      if (_coversFocus(bar, panel)) {
        hide()
      }
    })
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && isPastTitle()) {
      scrolling.settle(window.scrollY)
      showBriefly()
    }
  })
}

export { initGuideBar }
