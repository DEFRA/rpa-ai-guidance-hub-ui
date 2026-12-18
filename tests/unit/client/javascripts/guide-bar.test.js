// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/dom'

import { initGuideBar } from '../../../../src/client/javascripts/guide-bar.js'

const SHOWN = 'app-guide-bar--shown'
const BAR_HEIGHT = 64

// How far down the page the title ends.
const TITLE_END = 200

// The script listens on the window and the document, which outlive each test:
// take off what each test added, so one test's bar does not follow another's
// scrolling.
let listeners

// What tells the script its panel's size has changed, as jsdom lays nothing out.
let resized

function collectListeners (target) {
  const listen = target.addEventListener.bind(target)

  vi.spyOn(target, 'addEventListener').mockImplementation((...listener) => {
    listeners.push(() => target.removeEventListener(...listener))
    listen(...listener)
  })
}

beforeEach(() => {
  listeners = []
  collectListeners(window)
  collectListeners(document)
  vi.useFakeTimers()
  vi.stubGlobal('ResizeObserver', class {
    constructor (callback) { resized = callback }
    observe () {}
  })
})

afterEach(() => {
  listeners.forEach(remove => remove())
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
  document.documentElement.removeAttribute('style')
})

/** jsdom lays nothing out, so an element says where in the window it is. */
function placeAt (element, { top, bottom, left = 300, right = 900 }) {
  element.getBoundingClientRect = () => ({ top, bottom, left, right })
}

/** Scrolls the page to a position, as the reader does, and draws a frame. */
function scrollTo (position) {
  vi.stubGlobal('scrollY', position)
  fireEvent.scroll(window)
  vi.advanceTimersToNextFrame()
}

function scrollThrough (...positions) {
  positions.forEach(scrollTo)
}

/** A guide's bar, title and a button, as `guide/page.njk` makes them. */
function render ({ at = 0 } = {}) {
  vi.stubGlobal('scrollY', at)
  document.body.innerHTML = `
    <div data-guide-bar data-testid="bar"><div data-guide-bar-panel></div></div>
    <h1 data-guide-title>Claiming the SFI payment</h1>
    <button type="button">Stepper</button>`

  const bar = screen.getByTestId('bar')

  placeAt(bar, { top: 0, bottom: 0 })
  Object.defineProperty(bar.firstElementChild, 'offsetHeight', { value: BAR_HEIGHT, configurable: true })
  screen.getByRole('heading').getBoundingClientRect = () => ({ bottom: TITLE_END - window.scrollY })
  initGuideBar()

  return bar
}

/** Leaves the tab, or returns to it. */
function turnTab (visibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visibilityState)
  fireEvent(document, new window.Event('visibilitychange'))
}

/** Focuses the button from the keyboard, where it is in the window. */
function tabToButton (place) {
  const button = screen.getByRole('button')

  placeAt(button, place)
  fireEvent.keyDown(document.body, { key: 'Tab' })
  button.focus()
  vi.advanceTimersToNextFrame()
}

describe('scrolling', () => {
  test('shows the bar on a scroll up of more than 10 pixels, past the title', () => {
    const bar = render()

    scrollThrough(1000, 989)

    expect(bar).toHaveClass(SHOWN)
  })

  test('leaves the bar hidden on a scroll up of 10 pixels', () => {
    const bar = render()

    scrollThrough(1000, 990)

    expect(bar).not.toHaveClass(SHOWN)
  })

  test('measures a scroll up from the furthest the reader went down, however small their last scrolls', () => {
    const bar = render()

    scrollThrough(1000, 1009, 998)

    expect(bar).toHaveClass(SHOWN)
  })

  test('measures it from there before the reader has gone far enough down to tell', () => {
    const bar = render({ at: 1000 })

    scrollThrough(1009, 998)

    expect(bar).toHaveClass(SHOWN)
  })

  test('adds up small scrolls the same way', () => {
    const bar = render()

    scrollThrough(1000, 995, 990, 985)

    expect(bar).toHaveClass(SHOWN)
  })

  test('hides the bar on a scroll down of more than 10 pixels, and not of 10', () => {
    const bar = render()

    scrollThrough(1000, 900, 910)
    expect(bar).toHaveClass(SHOWN)

    scrollTo(911)
    expect(bar).not.toHaveClass(SHOWN)
  })

  test('hides the bar once any of the title is in sight again', () => {
    const bar = render()

    scrollThrough(1000, TITLE_END)
    expect(bar).toHaveClass(SHOWN)

    scrollTo(TITLE_END - 1)
    expect(bar).not.toHaveClass(SHOWN)
  })

  test('leaves the bar hidden on a small scroll down that takes the title out of sight', () => {
    const bar = render()

    scrollThrough(1000, TITLE_END - 1, TITLE_END + 4)

    expect(bar).not.toHaveClass(SHOWN)
  })
})

describe('returning to the tab', () => {
  test('shows the bar for 3 seconds, past the title', () => {
    const bar = render({ at: 1000 })

    turnTab('hidden')
    expect(bar).not.toHaveClass(SHOWN)

    turnTab('visible')
    vi.advanceTimersByTime(2999)
    expect(bar).toHaveClass(SHOWN)

    vi.advanceTimersByTime(1)
    expect(bar).not.toHaveClass(SHOWN)
  })

  test('leaves the bar hidden while the title is in sight', () => {
    const bar = render()

    turnTab('visible')

    expect(bar).not.toHaveClass(SHOWN)
  })

  test('keeps the bar for a reader who scrolls up meanwhile', () => {
    const bar = render({ at: 1000 })

    turnTab('visible')
    scrollTo(900)
    vi.advanceTimersByTime(3000)

    expect(bar).toHaveClass(SHOWN)
  })

  test('keeps the bar for a reader who scrolls down a little and then up', () => {
    const bar = render({ at: 1000 })

    turnTab('visible')
    scrollThrough(1009, 998)
    vi.advanceTimersByTime(3000)

    expect(bar).toHaveClass(SHOWN)
  })

  test('hides the bar at once for a reader who scrolls down', () => {
    const bar = render({ at: 1000 })

    turnTab('visible')
    scrollTo(1100)

    expect(bar).not.toHaveClass(SHOWN)
  })

  test('keeps the bar through a small scroll', () => {
    const bar = render({ at: 1000 })

    turnTab('visible')
    scrollTo(1005)

    expect(bar).toHaveClass(SHOWN)
  })
})

describe('keyboard focus', () => {
  const UNDER_BAR = { top: 20, bottom: 50 }

  test('hides the bar when it moves to something the bar covers', () => {
    const bar = render()

    scrollThrough(1000, 900)
    tabToButton(UNDER_BAR)

    expect(bar).not.toHaveClass(SHOWN)
  })

  test('keeps the bar when it moves to something below or beside the bar', () => {
    const bar = render()

    scrollThrough(1000, 900)
    tabToButton({ top: BAR_HEIGHT, bottom: 100 })
    expect(bar).toHaveClass(SHOWN)

    screen.getByRole('button').blur()
    tabToButton({ ...UNDER_BAR, left: 0, right: 300 })
    expect(bar).toHaveClass(SHOWN)
  })

  test('leaves the bar hidden on a scroll up while it would cover what has focus, and shows it after', () => {
    const bar = render()

    scrollTo(1000)
    tabToButton(UNDER_BAR)
    scrollTo(900)
    expect(bar).not.toHaveClass(SHOWN)

    screen.getByRole('button').blur()
    scrollTo(899)
    expect(bar).toHaveClass(SHOWN)
  })
})

test('gives the styles the bar\'s height, and again when it changes', () => {
  const bar = render()

  function height () {
    return document.documentElement.style.getPropertyValue('--app-guide-bar-height')
  }

  expect(height()).toBe('64px')

  Object.defineProperty(bar.firstElementChild, 'offsetHeight', { value: 190 })
  resized()
  expect(height()).toBe('190px')
})

test('does nothing on a page without the bar', () => {
  document.body.innerHTML = '<h1 data-guide-title>Claiming the SFI payment</h1>'

  initGuideBar()

  expect(listeners).toEqual([])
})
