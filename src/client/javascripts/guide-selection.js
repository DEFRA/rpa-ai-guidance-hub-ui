/**
 * The bulk upload review's "Select all" and "Clear selection" buttons, and its
 * count of the guides selected. The selection is kept for the tab, so that it
 * is still there after opening a guide's details.
 */

const KEY_PREFIX = 'guide-selection:'

const SELECTORS = {
  form: '[data-guide-selection]',
  controls: '[data-guide-selection-controls]',
  count: '[data-guide-selection-count]',
  all: '[data-guide-selection-all]',
  none: '[data-guide-selection-none]',
  checkbox: 'input[type="checkbox"]'
}

/**
 * @returns {void}
 */
function initGuideSelection () {
  const form = document.querySelector(SELECTORS.form)

  if (!form) {
    return
  }

  const update = () => {
    _showCount(form)
    _keep(form)
  }

  _restore(form)
  _showCount(form)

  form.addEventListener('change', update)

  form.querySelector(SELECTORS.all).addEventListener('click', () => {
    _checkAll(form, true)
    update()
  })

  form.querySelector(SELECTORS.none).addEventListener('click', () => {
    _checkAll(form, false)
    update()
  })

  // The browser may put its own copy of the selection back after this runs.
  window.addEventListener('pageshow', () => _showCount(form))

  form.querySelector(SELECTORS.controls).hidden = false
}

/**
 * @private
 */
function _checkboxesOf (form) {
  return [...form.querySelectorAll(SELECTORS.checkbox)]
}

/**
 * @private
 */
function _selectedIn (form) {
  return _checkboxesOf(form).filter((checkbox) => checkbox.checked)
}

/**
 * @private
 */
function _checkAll (form, checked) {
  _checkboxesOf(form).forEach((checkbox) => { checkbox.checked = checked })
}

/**
 * @private
 */
function _showCount (form) {
  const count = form.querySelector(SELECTORS.count)

  count.textContent = String(_selectedIn(form).length)
}

/**
 * @private
 */
function _key () {
  return `${KEY_PREFIX}${window.location.pathname}`
}

/**
 * @private
 */
function _keep (form) {
  const selected = _selectedIn(form).map((checkbox) => checkbox.value)

  try {
    window.sessionStorage.setItem(_key(), JSON.stringify(selected))
  } catch {
    // Storage can be turned off. The selection still works on this page.
  }
}

/**
 * @private
 */
function _restore (form) {
  try {
    const selected = JSON.parse(window.sessionStorage.getItem(_key()))

    if (!selected) {
      return
    }

    _checkboxesOf(form).forEach((checkbox) => {
      checkbox.checked = selected.includes(checkbox.value)
    })
  } catch {
    // As above, or it was not kept by this script: leave the page's own.
  }
}

export {
  initGuideSelection
}
