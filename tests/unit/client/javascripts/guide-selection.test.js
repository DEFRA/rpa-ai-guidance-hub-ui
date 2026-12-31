// @vitest-environment jsdom
import { screen } from '@testing-library/dom'

import { initGuideSelection } from '../../../../src/client/javascripts/guide-selection.js'

function showPage () {
  document.body.innerHTML = `
    <form data-guide-selection>
      <div data-guide-selection-controls hidden>
        <p role="status"><span data-guide-selection-count>1</span> of 2</p>
        <button type="button" data-guide-selection-all>Select all</button>
        <button type="button" data-guide-selection-none>Clear</button>
      </div>
      <input type="checkbox" aria-label="Claim" value="claim" checked>
      <input type="checkbox" aria-label="Visit" value="visit">
    </form>`

  initGuideSelection()
}

function click (role, name) {
  screen.getByRole(role, { name }).click()
}

describe('initGuideSelection', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    showPage()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('does nothing on other pages', () => {
    document.body.innerHTML = ''

    expect(initGuideSelection).not.toThrow()
  })

  test('selects all', () => {
    click('button', 'Select all')

    expect(screen.getByRole('status')).toHaveTextContent('2 of 2')
    expect(screen.getByRole('checkbox', { name: 'Visit' })).toBeChecked()
  })

  test('clears the selection', () => {
    click('button', 'Clear')

    expect(screen.getByRole('status')).toHaveTextContent('0 of 2')
    expect(screen.getByRole('checkbox', { name: 'Claim' })).not.toBeChecked()
  })

  test('counts one selected by hand', () => {
    click('checkbox', 'Visit')

    expect(screen.getByRole('status')).toHaveTextContent('2 of 2')
  })

  test('counts what the browser puts back', () => {
    screen.getByRole('checkbox', { name: 'Visit' }).checked = true
    window.dispatchEvent(new Event('pageshow'))

    expect(screen.getByRole('status')).toHaveTextContent('2 of 2')
  })

  test('keeps the selection for the next visit', () => {
    click('checkbox', 'Claim')
    click('checkbox', 'Visit')
    showPage()

    expect(screen.getByRole('checkbox', { name: 'Claim' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Visit' })).toBeChecked()
  })

  test('works without storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Denied')
    })

    showPage()
    click('button', 'Select all')

    expect(screen.getByRole('status')).toHaveTextContent('2 of 2')
  })
})
