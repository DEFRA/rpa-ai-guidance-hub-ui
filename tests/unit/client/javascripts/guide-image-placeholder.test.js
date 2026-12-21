// @vitest-environment jsdom
import { within } from '@testing-library/dom'

import { hasFailed, showImagePlaceholder } from '../../../../src/client/javascripts/guide-image-placeholder.js'

/**
 * @param {Partial<HTMLImageElement>} state
 * @returns {HTMLImageElement} An image in the page, as the browser has it
 */
function imageIn (state = {}) {
  document.body.innerHTML = '<p><img src="/guides/g/assets/a.png" alt="The Save button"></p>'

  const image = document.querySelector('img')

  Object.entries(state).forEach(([name, value]) => Object.defineProperty(image, name, { value }))

  return image
}

describe('showImagePlaceholder', () => {
  test('replaces the image', () => {
    showImagePlaceholder(imageIn())

    const page = within(document.body)

    expect(page.queryByAltText('The Save button')).not.toBeInTheDocument()
    expect(document.querySelector('p')).toContainElement(page.getByText('The picture of ‘The Save button’ cannot be shown.'))
  })

  test('says why, with the alt text', () => {
    showImagePlaceholder(imageIn())

    const page = within(document.body)

    expect(page.getByText('The picture of ‘The Save button’ cannot be shown.')).toBeInTheDocument()
    expect(page.getByText('Refresh the page to try again. If it still does not show, contact the AI Capability and Enablement team.')).toBeInTheDocument()
  })

  test('shows one placeholder when called twice', () => {
    const image = imageIn()

    showImagePlaceholder(image)
    showImagePlaceholder(image)

    expect(within(document.body).getAllByText('The picture of ‘The Save button’ cannot be shown.')).toHaveLength(1)
  })
})

describe('hasFailed', () => {
  test.each([
    [{ complete: true, naturalWidth: 0 }, true],
    [{ complete: true, naturalWidth: 640 }, false],
    [{ complete: false, naturalWidth: 0 }, false]
  ])('is %o → %s', (state, expected) => {
    expect(hasFailed(imageIn(state))).toBe(expected)
  })
})
