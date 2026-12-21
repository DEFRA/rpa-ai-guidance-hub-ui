import { hasFailed, showImagePlaceholder } from './guide-image-placeholder.js'

const TOOLTIP_DISMISSED_CLASS = 'app-side-nav__rail-item--tooltip-dismissed'

/**
 * Lets Esc dismiss a tooltip while its control is hovered or focused, until
 * the pointer leaves the control or it loses focus. The page listens for every
 * control, so one drawn later, as the guide viewer draws its headings'
 * controls, works the same.
 * @returns {void}
 */
function initRailTooltips () {
  const reset = (event) => {
    const item = _tooltipOf(event.target)

    if (item && !item.contains(event.relatedTarget)) {
      item.classList.remove(TOOLTIP_DISMISSED_CLASS)
    }
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      [_tooltipOf(event.target), document.querySelector('[data-side-nav-tooltip]:hover')]
        .forEach((item) => item?.classList.add(TOOLTIP_DISMISSED_CLASS))
    }
  })
  document.addEventListener('focusout', reset)
  document.addEventListener('mouseout', reset)
}

/**
 * @param {EventTarget|null} target
 * @returns {Element|null} The control with a tooltip that `target` is in, if any
 */
function _tooltipOf (target) {
  return target instanceof window.Element ? target.closest('[data-side-nav-tooltip]') : null
}

/**
 * Marks guide images as `is-loaded` so the styles can reserve space for the
 * ones still loading, and puts a placeholder where one fails to load.
 * @returns {void}
 */
function initGuideImages () {
  const root = document.querySelector('.app-guide-reading')

  if (!root) {
    return
  }

  root.classList.add('app-guide-reading--track-images')

  const markLoaded = (image) => image.classList.add('is-loaded')
  const onLoad = (event) => {
    if (event.target.tagName === 'IMG') {
      markLoaded(event.target)
    }
  }
  const onError = (event) => {
    if (event.target.tagName === 'IMG') {
      showImagePlaceholder(event.target)
    }
  }

  // `load` and `error` do not bubble, so capture them
  root.addEventListener('load', onLoad, true)
  root.addEventListener('error', onError, true)

  root.querySelectorAll('img').forEach((image) => {
    if (hasFailed(image)) {
      showImagePlaceholder(image)

      return
    }

    if (image.complete) {
      markLoaded(image)
    }
  })
}

export { initGuideImages, initRailTooltips }
