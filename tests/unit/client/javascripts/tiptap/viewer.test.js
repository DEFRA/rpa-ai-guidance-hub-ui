// @vitest-environment jsdom
import { within } from '@testing-library/dom'

import { mount } from '../../../../../src/client/javascripts/tiptap/viewer.js'

const MARKDOWN = '![](/guides/g/assets/a.png)'

/**
 * @param {Partial<Record<'complete'|'naturalWidth', unknown>>} state - How
 *   the browser has the guide's images when the viewer mounts
 * @returns {import('@tiptap/core').Editor}
 */
function viewerWith (state) {
  Object.entries(state).forEach(([name, value]) =>
    vi.spyOn(window.HTMLImageElement.prototype, name, 'get').mockReturnValue(value)
  )

  document.body.innerHTML = `<div data-tiptap-markdown><script type="application/json">${JSON.stringify(MARKDOWN)}</script></div>`

  return mount(document.querySelector('[data-tiptap-markdown]'))
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('mount', () => {
  test('shows a placeholder for an image already failed', () => {
    viewerWith({ complete: true, naturalWidth: 0 })

    const page = within(document.body)

    expect(page.queryByAltText('')).not.toBeInTheDocument()
    expect(page.getByText('This picture cannot be shown.')).toBeInTheDocument()
  })

  test('keeps the Markdown of an image already failed', () => {
    const editor = viewerWith({ complete: true, naturalWidth: 0 })

    expect(editor.getMarkdown()).toBe(MARKDOWN)
  })

  test('keeps an image already loaded', () => {
    viewerWith({ complete: true, naturalWidth: 640 })

    const page = within(document.body)

    expect(page.getByAltText('')).toHaveClass('is-loaded')
    expect(page.queryByText('This picture cannot be shown.')).not.toBeInTheDocument()
  })

  test('renders around an unparseable image', () => {
    const markdown = 'Before\n\n![](/\\\\[)\n\nAfter'

    document.body.innerHTML = `<div data-tiptap-markdown><script type="application/json">${JSON.stringify(markdown)}</script></div>`

    mount(document.querySelector('[data-tiptap-markdown]'))

    const page = within(document.body)

    expect(page.getByText('Before')).toBeInTheDocument()
    expect(page.getByText('After')).toBeInTheDocument()
  })
})
