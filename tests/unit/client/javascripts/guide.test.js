// @vitest-environment jsdom
import { within } from '@testing-library/dom'

import { initGuideImages, initRailTooltips } from '../../../../src/client/javascripts/guide.js'

const DISMISSED = 'app-side-nav__rail-item--tooltip-dismissed'

// The guide viewer draws its headings' controls after the page has started, so
// each control here is drawn after the tooltips are set going.
describe('initRailTooltips', () => {
  let control, other

  beforeAll(() => {
    document.body.innerHTML = '<main></main>'
    initRailTooltips()
  })

  beforeEach(() => {
    document.querySelector('main').innerHTML = '<a href="/bookmark" data-side-nav-tooltip><span>Bookmark</span></a><a href="/other">Other</a>'
    control = document.querySelector('[data-side-nav-tooltip]')
    other = document.querySelector('a[href="/other"]')
  })

  function pressEscape () {
    document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  }

  test('lets Esc dismiss the tooltip of a control drawn later, while the control has focus', () => {
    control.focus()

    pressEscape()

    expect(control.classList.contains(DISMISSED)).toBe(true)
  })

  test('shows the tooltip again once the control loses focus', () => {
    control.focus()
    pressEscape()

    other.focus()

    expect(control.classList.contains(DISMISSED)).toBe(false)
  })

  test('shows the tooltip again once the pointer leaves the control, and not while it moves within it', () => {
    control.classList.add(DISMISSED)

    control.dispatchEvent(new window.MouseEvent('mouseout', { bubbles: true, relatedTarget: control.firstChild }))
    const whileWithin = control.classList.contains(DISMISSED)
    control.dispatchEvent(new window.MouseEvent('mouseout', { bubbles: true, relatedTarget: other }))

    expect(whileWithin).toBe(true)
    expect(control.classList.contains(DISMISSED)).toBe(false)
  })
})

describe('initGuideImages', () => {
  function guideWith (state = {}) {
    document.body.innerHTML = '<div class="app-guide-reading"><p><img src="/guides/g/assets/a.png" alt="" loading="lazy"></p></div>'

    const image = document.querySelector('img')

    Object.entries(state).forEach(([name, value]) => Object.defineProperty(image, name, { value }))

    initGuideImages()

    return image
  }

  test('shows a placeholder when an image fails', () => {
    const image = guideWith()

    image.dispatchEvent(new window.Event('error'))

    const page = within(document.body)

    expect(page.queryByAltText('')).not.toBeInTheDocument()
    expect(page.getByText('This picture cannot be shown.')).toBeInTheDocument()
  })

  test('keeps an image that loads', () => {
    const image = guideWith()

    image.dispatchEvent(new window.Event('load'))

    expect(image).toBeInTheDocument()
    expect(image).toHaveClass('is-loaded')
    expect(within(document.body).queryByText('This picture cannot be shown.')).not.toBeInTheDocument()
  })

  test('shows a placeholder for an image already failed', () => {
    guideWith({ complete: true, naturalWidth: 0 })

    const page = within(document.body)

    expect(page.queryByAltText('')).not.toBeInTheDocument()
    expect(page.getByText('This picture cannot be shown.')).toBeInTheDocument()
  })

  test('keeps an image already loaded', () => {
    const image = guideWith({ complete: true, naturalWidth: 640 })

    expect(image).toBeInTheDocument()
    expect(image).toHaveClass('is-loaded')
    expect(within(document.body).queryByText('This picture cannot be shown.')).not.toBeInTheDocument()
  })
})
