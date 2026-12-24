/**
 * Key used to store guide upload session data in yar
 * @type {string}
 */
const SESSION_KEY = 'guide-upload'

/**
 * Key used to carry a converted guide over the redirect to its
 * confirmation, once
 */
const CONVERTED_GUIDE_KEY = 'converted-guide'

/**
 * Wrapper around session-stored uploads providing a small API used by
 * create-guidance flows.
 *
 * Each upload carries its own progress (`completedStepIds`), so a re-upload
 * after a rejected file starts from scratch rather than inheriting the
 * previous upload's completed checks.
 */
class GuideUpload {
  #uploads

  /**
   * Create a GuideUpload wrapper
   *
   * @param {Object} [data] - Plain object read from session storage
   * @param {Array<{uploadId: string, completedStepIds?: Array<string>, fileId?: string|null, metadata?: Object}>} [data.uploads] - Upload entries, oldest first
   */
  constructor (data) {
    this.#uploads = data?.uploads ?? []
  }

  /**
   * The most recent upload entry - null if none
   *
   * @returns {{uploadId: string, completedStepIds?: Array<string>, metadata?: Object}|null}
   */
  get #activeUpload () {
    return this.#uploads.at(-1) ?? null
  }

  /**
   * The active upload while its answers can change - null once the API has
   * accepted its conversion, as the API saves the answers it was given then
   * whatever they say later; null too if there is no upload
   *
   * @returns {Object|null}
   */
  get #answerableUpload () {
    return this.#activeUpload?.submitted ? null : this.#activeUpload
  }

  /**
   * The active (most recent) upload id - null if none
   *
   * @returns {string|null}
   */
  get activeUploadId () {
    return this.#activeUpload?.uploadId ?? null
  }

  /**
   * Steps confirmed complete for the active upload
   *
   * @returns {Array<string>}
   */
  get completedStepIds () {
    return this.#activeUpload?.completedStepIds ?? []
  }

  /**
   * Metadata captured for the active upload
   *
   * @returns {Object|null}
   */
  get metadata () {
    return this.#activeUpload?.metadata ?? null
  }

  /**
   * The fileId captured for the active upload once cdp-uploader reports the
   * scanned file - null if not yet known
   * @returns {string|null}
   */
  get fileId () {
    return this.#activeUpload?.fileId ?? null
  }

  /**
   * The guide the active upload is a new version of - null for a new guide,
   * or before it is chosen
   * @returns {string|null}
   */
  get updatesGuideId () {
    return this.#activeUpload?.updatesGuideId ?? null
  }

  /**
   * The version of that guide the new version replaces: its latest when it
   * was chosen - null for a new guide, or before it is chosen
   * @returns {string|null}
   */
  get replacesVersionId () {
    return this.#activeUpload?.replacesVersionId ?? null
  }

  /**
   * Whether the API has accepted the active upload's answers, which fixes them
   * @returns {boolean}
   */
  get isSubmitted () {
    return Boolean(this.#activeUpload?.submitted)
  }

  /**
   * Whether the API has had a staging record of the active upload's file, so
   * that one missing now has expired
   * @returns {boolean}
   */
  get wasStaged () {
    return Boolean(this.#activeUpload?.staged) || this.isSubmitted
  }

  /**
   * Does the session wrapper contain at least one upload
   * @returns {boolean}
   */
  hasUpload () {
    return this.activeUploadId !== null
  }

  /**
   * Record a new upload id, making it the active upload. It keeps the answers
   * given for the upload it replaces, but not the version those replace, which
   * may no longer be the guide's latest.
   * @param {string} uploadId
   * @returns {void}
   */
  addUpload (uploadId) {
    const replaced = this.#activeUpload
    const upload = { uploadId, completedStepIds: [] }

    if (replaced?.metadata) {
      upload.metadata = replaced.metadata
      upload.updatesGuideId = replaced.updatesGuideId ?? null
    }

    this.#uploads.push(upload)
  }

  /**
   * Update the list of completed step IDs for the active upload
   * @param {Array<string>} completedStepIds
   * @returns {void}
   */
  setCompletedStepIds (completedStepIds) {
    if (this.#activeUpload) {
      this.#activeUpload.completedStepIds = [...completedStepIds]
    }
  }

  /**
   * Set the fileId captured for the active upload
   * @param {string} fileId
   * @returns {void}
   */
  setFileId (fileId) {
    if (this.#activeUpload) {
      this.#activeUpload.fileId = fileId
    }
  }

  /**
   * Record that the API has a staging record of the active upload's file
   * @returns {void}
   */
  setStaged () {
    if (this.#activeUpload) {
      this.#activeUpload.staged = true
    }
  }

  /**
   * Make the active upload a new version of a guide, or (null) a new guide.
   * A different choice starts the details again with the answers given: the
   * guide's own for a new version, none for a new guide, and the version
   * they came from, which the new version replaces. The same choice again
   * keeps the details, with any changes made to them since, and the version
   * they came from, if it is known. Once the conversion is submitted, nothing
   * changes.
   * @param {string|null} guideId
   * @param {Object} answers - What the details start with
   * @param {string|null} [replacesVersionId] - The guide's latest version
   * @returns {void}
   */
  setUpdatesGuideId (guideId, answers, replacesVersionId = null) {
    const upload = this.#answerableUpload

    if (!upload) {
      return
    }

    if (guideId === this.updatesGuideId) {
      upload.replacesVersionId ??= replacesVersionId
      return
    }

    upload.updatesGuideId = guideId
    upload.replacesVersionId = replacesVersionId
    upload.metadata = { ...answers }
  }

  /**
   * Update or set metadata for the active upload
   *
   * Performs a shallow merge onto any metadata already captured, so
   * successive calls from different create-guidance screens build up one
   * combined object rather than replacing it - pass only the keys owned by
   * the current step. `undefined` values are dropped rather than merged, so
   * a step can't accidentally null out a key set by an earlier step. Note
   * this merge is shallow: an object-valued key is replaced wholesale, not
   * deep-merged, so two screens should not both write into the same
   * nested key. Once the conversion is submitted, nothing changes.
   *
   * @param {Object} metadata
   * @returns {void}
   */
  setMetadata (metadata) {
    const upload = this.#answerableUpload

    if (upload) {
      const providedEntries = Object.entries(metadata).filter(
        ([, value]) => value !== undefined
      )

      upload.metadata = {
        ...(upload.metadata),
        ...Object.fromEntries(providedEntries)
      }
    }
  }

  /**
   * Fix the active upload's answers - the guide it updates, if any, and its
   * details - once the API has accepted them for conversion
   * @returns {void}
   */
  setSubmitted () {
    if (this.#activeUpload) {
      this.#activeUpload.submitted = true
    }
  }

  /**
   * Serialize to a plain object that can be saved into the yar session
   * @returns {{uploads: Array<Object>}}
   */
  toPlainObject () {
    return {
      uploads: this.#uploads
    }
  }
}

/**
 * Create a new GuideUpload instance and persist it to the session
 *
 * @param {import('@hapi/hapi').Request} request - Hapi request object with yar
 * @returns {GuideUpload} The created GuideUpload wrapper
 */
function createGuideUpload (request) {
  const upload = new GuideUpload()

  request.yar.set(SESSION_KEY, upload.toPlainObject())

  return upload
}

/**
 * Retrieve the stored GuideUpload wrapper from the session, if any
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {GuideUpload|null}
 */
function getGuideUpload (request) {
  const data = request.yar.get(SESSION_KEY)

  return data ? new GuideUpload(data) : null
}

/**
 * Remove all guide upload session data, so the next visit to the journey
 * starts from scratch
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {void}
 */
function clearGuideUpload (request) {
  request.yar.clear(SESSION_KEY)
}

/**
 * Append a new upload id to the stored GuideUpload in session
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {string} uploadId
 * @returns {void}
 */
function addGuideUpload (request, uploadId) {
  const upload = getGuideUpload(request) ?? new GuideUpload()

  upload.addUpload(uploadId)

  request.yar.set(SESSION_KEY, upload.toPlainObject())
}

/**
 * Update the completed step IDs of the active upload in session
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {Array<string>} completedStepIds
 * @returns {void}
 */
function setGuideUploadCompletedSteps (request, completedStepIds) {
  const upload = getGuideUpload(request)

  if (upload) {
    upload.setCompletedStepIds(completedStepIds)
    request.yar.set(SESSION_KEY, upload.toPlainObject())
  }
}

/**
 * Record the fileId captured for the active upload in session
 * @param {import('@hapi/hapi').Request} request
 * @param {string} fileId
 * @returns {void}
 */
function setGuideUploadFileId (request, fileId) {
  const upload = getGuideUpload(request)

  if (upload) {
    upload.setFileId(fileId)
    request.yar.set(SESSION_KEY, upload.toPlainObject())
  }
}

/**
 * Record in session that the API has a staging record of the active upload's
 * file; see `GuideUpload#wasStaged`
 * @param {import('@hapi/hapi').Request} request
 * @returns {void}
 */
function setGuideUploadStaged (request) {
  const upload = getGuideUpload(request)

  if (upload) {
    upload.setStaged()
    request.yar.set(SESSION_KEY, upload.toPlainObject())
  }
}

/**
 * Make the active upload a new version of a guide, or (null) a new guide, in
 * session; see `GuideUpload#setUpdatesGuideId`
 * @param {import('@hapi/hapi').Request} request
 * @param {string|null} guideId
 * @param {Object} answers - What the details start with
 * @param {string|null} [replacesVersionId] - The guide's latest version
 * @returns {void}
 */
function setGuideUploadUpdates (request, guideId, answers, replacesVersionId) {
  const upload = getGuideUpload(request)

  if (upload) {
    upload.setUpdatesGuideId(guideId, answers, replacesVersionId)
    request.yar.set(SESSION_KEY, upload.toPlainObject())
  }
}

/**
 * Fix the answers of the active upload in session, once the API has accepted
 * its conversion; see `GuideUpload#setSubmitted`
 * @param {import('@hapi/hapi').Request} request
 * @returns {void}
 */
function setGuideUploadSubmitted (request) {
  const upload = getGuideUpload(request)

  if (upload) {
    upload.setSubmitted()
    request.yar.set(SESSION_KEY, upload.toPlainObject())
  }
}

/**
 * Update the metadata of the active upload in session
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {Object} metadata
 * @returns {void}
 */
function setGuideUploadMetadata (request, metadata) {
  const upload = getGuideUpload(request)

  if (upload) {
    upload.setMetadata(metadata)
    request.yar.set(SESSION_KEY, upload.toPlainObject())
  }
}

/**
 * Get the metadata of the active upload from session
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {Object|null}
 */
function getGuideUploadMetadata (request) {
  const upload = getGuideUpload(request)

  return upload?.metadata ?? null
}

/**
 * Remember the guide just converted from the upload - its title, whether it
 * is a new version of a guide, and its id, to open it by - for its
 * confirmation page only. The upload itself is cleared, so this is all that
 * survives the redirect.
 *
 * Flash queues values, so a guide converted before an earlier one's
 * confirmation was seen would queue behind it. Taking the earlier one first
 * leaves only the latest to confirm.
 *
 * @param {import('@hapi/hapi').Request} request - Hapi request object with yar
 * @param {GuideUpload} upload - The upload just converted
 * @param {string|null} [guideId] - The new guide the API made of it. A new
 *   version is of the guide the upload updates, whatever is given here
 */
function flashConvertedGuide (request, upload, guideId = null) {
  request.yar.flash(CONVERTED_GUIDE_KEY)
  request.yar.flash(CONVERTED_GUIDE_KEY, {
    guideTitle: upload.metadata?.guideTitle,
    isNewVersion: Boolean(upload.updatesGuideId),
    guideId: upload.updatesGuideId ?? guideId
  })
}

/**
 * Take the guide just converted, which can be taken once.
 *
 * @param {import('@hapi/hapi').Request} request - Hapi request object with yar
 * @returns {{guideTitle: string, isNewVersion: boolean, guideId: string|null}|null}
 *   null when nothing has been converted or it was already taken
 */
function takeConvertedGuide (request) {
  const [convertedGuide] = request.yar.flash(CONVERTED_GUIDE_KEY)

  return convertedGuide ?? null
}

export {
  SESSION_KEY,
  GuideUpload,
  getGuideUpload,
  createGuideUpload,
  clearGuideUpload,
  addGuideUpload,
  setGuideUploadCompletedSteps,
  setGuideUploadFileId,
  setGuideUploadMetadata,
  setGuideUploadStaged,
  setGuideUploadSubmitted,
  setGuideUploadUpdates,
  getGuideUploadMetadata,
  flashConvertedGuide,
  takeConvertedGuide
}
