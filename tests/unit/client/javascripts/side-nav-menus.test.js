// @vitest-environment jsdom
import { screen } from '@testing-library/dom'

import { initSideNavMenus } from '../../../../src/client/javascripts/side-nav-menus.js'

// The script listens on the document, which outlives each test: take off
// what each test added, so one test's menus do not answer another's clicks.
const listenOnDocument = document.addEventListener.bind(document)
let documentListeners

describe('initSideNavMenus', () => {
  /** Two pinned guides, each with its menu, as `common/side-nav.njk` makes them. */
  function render () {
    document.body.innerHTML = `
      <nav aria-label="Guidance hub">
        <ul>
          <li>
            <a href="/guides/1">Claiming a payment</a>
            <details data-side-nav-menu>
              <summary>More actions for Claiming a payment</summary>
              <div class="app-side-nav__popover">
                <a href="/guides/1">Open</a>
                <form method="post" action="/pin-toggle"><button type="submit">Unpin Claiming a payment</button></form>
              </div>
            </details>
          </li>
          <li>
            <a href="/guides/2">Closing a case</a>
            <details data-side-nav-menu>
              <summary>More actions for Closing a case</summary>
              <div class="app-side-nav__popover"><a href="/guides/2">Open</a></div>
            </details>
          </li>
        </ul>
        <a href="/logout">Sign out</a>
      </nav>`
  }

  /**
   * @returns {Promise<void>} Once a menu's toggle event has fired: jsdom fires
   *   a details element's after a task
   */
  function toggled () {
    return new Promise(resolve => setTimeout(resolve))
  }

  /**
   * @param {string} guide
   * @returns {HTMLElement} The button of the guide's menu
   */
  function buttonOf (guide) {
    return screen.getByText(`More actions for ${guide}`)
  }

  /**
   * @param {string} guide
   * @returns {HTMLDetailsElement} The guide's menu
   */
  function menuOf (guide) {
    return buttonOf(guide).parentElement
  }

  /**
   * @param {Element} element - Where the key is pressed
   * @param {string} key
   * @returns {boolean} False when the press was cancelled
   */
  function press (element, key) {
    return element.dispatchEvent(
      new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
    )
  }

  /**
   * @param {Element} from - What focus leaves
   * @param {Element|null} to - What takes it; null when the page loses it
   * @returns {boolean}
   */
  function moveFocus (from, to) {
    return from.dispatchEvent(
      new window.FocusEvent('focusout', { relatedTarget: to, bubbles: true })
    )
  }

  /**
   * @param {string} guide
   * @returns {Promise<HTMLDetailsElement>} The guide's menu, opened
   */
  async function open (guide) {
    const menu = menuOf(guide)

    menu.open = true
    await toggled()

    return menu
  }

  beforeEach(() => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn()

    documentListeners = []
    vi.spyOn(document, 'addEventListener').mockImplementation((...listener) => {
      documentListeners.push(listener)
      listenOnDocument(...listener)
    })
    render()
    initSideNavMenus()
  })

  afterEach(() => {
    documentListeners.forEach(listener => document.removeEventListener(...listener))
    vi.restoreAllMocks()
    delete window.HTMLElement.prototype.scrollIntoView
    document.body.innerHTML = ''
  })

  test('scrolls an opened menu into view', async () => {
    const menu = await open('Claiming a payment')
    const scrollIntoView = window.HTMLElement.prototype.scrollIntoView

    expect(scrollIntoView.mock.contexts).toEqual([menu.querySelector('.app-side-nav__popover')])
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
  })

  test('closes the open menu when another opens', async () => {
    const first = await open('Claiming a payment')
    const second = await open('Closing a case')

    expect(first.open).toBe(false)
    expect(second.open).toBe(true)
  })

  test('closes on Escape, with focus back on the menu\'s button', async () => {
    const menu = await open('Claiming a payment')
    const item = screen.getByRole('button', { name: 'Unpin Claiming a payment' })

    item.focus()
    press(item, 'Escape')

    expect(menu.open).toBe(false)
    expect(buttonOf('Claiming a payment')).toHaveFocus()
  })

  test('keeps Escape to itself, so it does not also close what the menu is in', async () => {
    const heard = vi.fn()

    document.querySelector('nav').addEventListener('keydown', heard)
    await open('Claiming a payment')
    press(buttonOf('Claiming a payment'), 'Escape')

    expect(heard).not.toHaveBeenCalled()
  })

  test('leaves Escape to others when the menu is closed', () => {
    const heard = vi.fn()

    document.querySelector('nav').addEventListener('keydown', heard)
    press(buttonOf('Claiming a payment'), 'Escape')

    expect(heard).toHaveBeenCalledTimes(1)
  })

  test('stays open on any other key', async () => {
    const menu = await open('Claiming a payment')

    press(buttonOf('Claiming a payment'), 'ArrowDown')

    expect(menu.open).toBe(true)
  })

  test('closes when focus moves out of it, and leaves focus where it went', async () => {
    const menu = await open('Claiming a payment')
    const next = screen.getByRole('link', { name: 'Closing a case' })

    next.focus()
    moveFocus(screen.getByRole('button', { name: 'Unpin Claiming a payment' }), next)

    expect(menu.open).toBe(false)
    expect(next).toHaveFocus()
  })

  test('stays open while focus moves within it', async () => {
    const menu = await open('Claiming a payment')

    moveFocus(buttonOf('Claiming a payment'), screen.getByRole('button', { name: 'Unpin Claiming a payment' }))

    expect(menu.open).toBe(true)
  })

  test('stays open when focus leaves the page, as when the user changes window', async () => {
    const menu = await open('Claiming a payment')

    moveFocus(buttonOf('Claiming a payment'), null)

    expect(menu.open).toBe(true)
  })

  test('closes on a click outside it', async () => {
    const menu = await open('Claiming a payment')

    document.querySelector('nav').dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }))

    expect(menu.open).toBe(false)
  })

  test('stays open on a click inside it', async () => {
    const menu = await open('Claiming a payment')
    const item = screen.getByRole('button', { name: 'Unpin Claiming a payment' })

    item.form.addEventListener('submit', event => event.preventDefault())
    item.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }))

    expect(menu.open).toBe(true)
  })

  test('does nothing on a page with no menus', () => {
    document.body.innerHTML = '<nav aria-label="Guidance hub"><a href="/hub">Hub</a></nav>'
    document.addEventListener.mockClear()

    initSideNavMenus()

    expect(document.addEventListener).not.toHaveBeenCalled()
  })
})
