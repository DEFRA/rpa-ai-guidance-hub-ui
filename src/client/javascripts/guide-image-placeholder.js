import { PLACEHOLDER_CLASS, placeholderLines } from '../../constants/guide-images.js'

/**
 * @param {string} alt - The picture's alt text
 * @returns {HTMLSpanElement} The placeholder the server draws for a picture
 *   that cannot be shown (`imagePlaceholderHtml`)
 */
function createImagePlaceholder (alt) {
  const placeholder = document.createElement('span')

  placeholder.className = PLACEHOLDER_CLASS

  placeholderLines(alt).forEach((text, index) => {
    const line = document.createElement('span')

    line.className = `${PLACEHOLDER_CLASS}__line`
    line.textContent = text

    if (index > 0) {
      placeholder.append(' ')
    }

    placeholder.append(line)
  })

  return placeholder
}

/**
 * Puts the placeholder where a picture that failed to load was, so the reader
 * can see, and hear, that there is one.
 *
 * @param {HTMLImageElement} image
 * @returns {void}
 */
function showImagePlaceholder (image) {
  if (!image.parentNode) {
    return
  }

  image.replaceWith(createImagePlaceholder(image.alt))
}

/**
 * @param {HTMLImageElement} image
 * @returns {boolean} Whether the browser has finished with the picture and
 *   could not show it
 */
function hasFailed (image) {
  return image.complete && image.naturalWidth === 0
}

export { createImagePlaceholder, hasFailed, showImagePlaceholder }
