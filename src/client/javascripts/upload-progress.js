/**
 * @module Shows that a file is on its way to cdp-uploader. The browser stays
 * on the form until the whole file is sent, so a form marked
 * `data-upload-form` says it is uploading and ignores further presses, which
 * would start the upload again. Without this script the form still works.
 */

const UPLOADING_BUTTON = 'form[data-upload-form] button[aria-disabled="true"]'
const UPLOADING_LABEL = 'Uploading…'
const UPLOADING_MESSAGE = 'Uploading your file. Do not close this page.'

/**
 * @private
 * @param {HTMLFormElement} form
 * @returns {HTMLElement} The form's live region, there before it has anything
 *   to say so that screen readers announce it
 */
function _addStatus (form) {
  const status = document.createElement('div')

  status.className = 'govuk-body app-upload-panel__status'
  status.setAttribute('role', 'status')
  form.append(status)

  return status
}

/**
 * @private
 * @param {HTMLFormElement} form
 * @returns {void}
 */
function _setupForm (form) {
  const button = form.querySelector('button[type="submit"]')

  if (!button) {
    return
  }

  const status = _addStatus(form)

  form.addEventListener('submit', (event) => {
    if (button.matches(UPLOADING_BUTTON)) {
      event.preventDefault()
      return
    }

    // Not `disabled`, which can lose the user's focus.
    button.setAttribute('aria-disabled', 'true')
    button.textContent = UPLOADING_LABEL
    status.textContent = UPLOADING_MESSAGE
  })
}

/**
 * Reloads a form the Back button restores after it was sent, as cdp-uploader
 * refuses a used one.
 *
 * @private
 * @param {PageTransitionEvent} event
 * @returns {void}
 */
function _reloadUsedForm (event) {
  if (!event.persisted) {
    return
  }

  if (document.querySelector(UPLOADING_BUTTON)) {
    window.location.reload()
  }
}

/**
 * @returns {void}
 */
function initUploadProgress () {
  document.querySelectorAll('form[data-upload-form]').forEach(_setupForm)

  window.addEventListener('pageshow', _reloadUsedForm)
}

export { initUploadProgress }
