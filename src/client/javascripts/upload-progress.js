/**
 * @module Shows that a file is on its way to cdp-uploader. The browser stays
 * on the form until the whole file is sent, so a form marked
 * `data-upload-form` says it is uploading and ignores further presses, which
 * would start the upload again. Without this script the form still works.
 */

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
  const label = button.textContent
  let isUploading = false

  form.addEventListener('submit', (event) => {
    if (isUploading) {
      event.preventDefault()
      return
    }

    isUploading = true

    // Not `disabled`, which can lose the user's focus.
    button.setAttribute('aria-disabled', 'true')
    button.textContent = UPLOADING_LABEL
    status.textContent = UPLOADING_MESSAGE
  })

  // The Back button can bring the page back as it was left.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) {
      return
    }

    isUploading = false

    button.removeAttribute('aria-disabled')
    button.textContent = label
    status.textContent = ''
  })
}

/**
 * @returns {void}
 */
function initUploadProgress () {
  document.querySelectorAll('form[data-upload-form]').forEach(_setupForm)
}

export { initUploadProgress }
