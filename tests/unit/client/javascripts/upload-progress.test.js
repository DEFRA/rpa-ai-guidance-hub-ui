// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/dom'

import { initUploadProgress } from '../../../../src/client/javascripts/upload-progress.js'

/**
 * @param {string} [attributes='data-upload-form'] - The form's attributes
 * @returns {HTMLFormElement}
 */
function render (attributes = 'data-upload-form') {
  document.body.innerHTML = `
    <form ${attributes}>
      <button type="button">Choose file</button>
      <button type="submit">Upload</button>
    </form>`

  initUploadProgress()

  return document.querySelector('form')
}

/**
 * @param {boolean} persisted - Whether the browser kept the page as it was left
 * @returns {void}
 */
function showPage (persisted) {
  window.dispatchEvent(new window.PageTransitionEvent('pageshow', { persisted }))
}

describe('initUploadProgress', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  test('says nothing before the upload starts', () => {
    render()

    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(screen.getByRole('button', { name: 'Upload' })).not.toHaveAttribute('aria-disabled')
  })

  test('sends the form and shows it is uploading', () => {
    const form = render()

    const isSent = fireEvent.submit(form)

    expect(isSent).toBe(true)
    expect(screen.getByRole('button', { name: 'Uploading…' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Uploading your file. Do not close this page.')
  })

  test('keeps focus on the button', () => {
    const form = render()

    screen.getByRole('button', { name: 'Upload' }).focus()
    fireEvent.submit(form)

    expect(screen.getByRole('button', { name: 'Uploading…' })).toHaveFocus()
  })

  test('ignores a second submit', () => {
    const form = render()

    fireEvent.submit(form)
    const isSentAgain = fireEvent.submit(form)

    expect(isSentAgain).toBe(false)
  })

  describe('when the page is shown again', () => {
    let reload

    beforeEach(() => {
      reload = vi.fn()
      vi.stubGlobal('location', { reload })
    })

    afterEach(() => vi.unstubAllGlobals())

    test('reloads a used form', () => {
      const form = render()

      fireEvent.submit(form)
      showPage(true)

      expect(reload).toHaveBeenCalledTimes(1)
    })

    test('keeps an unused form', () => {
      render()

      showPage(true)

      expect(reload).not.toHaveBeenCalled()
    })

    test('keeps uploading when the page was not restored', () => {
      const form = render()

      fireEvent.submit(form)
      showPage(false)

      expect(reload).not.toHaveBeenCalled()
      expect(screen.getByRole('button', { name: 'Uploading…' })).toBeInTheDocument()
    })
  })

  test('leaves other forms alone', () => {
    const form = render('')

    fireEvent.submit(form)

    expect(screen.getByRole('button', { name: 'Upload' })).toBeInTheDocument()
    expect(fireEvent.submit(form)).toBe(true)
  })

  test('leaves a form with no submit button alone', () => {
    document.body.innerHTML = '<form data-upload-form></form>'

    initUploadProgress()

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
