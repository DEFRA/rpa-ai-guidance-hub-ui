import { SCHEME_YEAR } from '../../../../constants/scheme-year.js'
import { NOT_SCHEME_SPECIFIC } from '../../../../services/reference-data.js'
import { mapValidationError, titleFor } from '../../form-errors.js'
import { formatStagedDocumentDate, toCheckboxOptions, toOptionValue, toOptionValues } from './view-helpers.js'

const BACK_URL = '/create-guidance/upload-guide/new-or-update'
const NOT_AVAILABLE = 'Not available'
const HEADING = 'The guide\'s details'

const FIELD_HREF_MAP = {
  guideTitle: '#guide-title',
  versionNumber: '#version-number',
  sourceLink: '#source-link',
  schemes: '#schemes'
}

/**
 * GuideDetailsViewModel - Form state and page data for screen 1 of metadata capture
 */
class GuideDetailsViewModel {
  /**
   * @param {Object} [data={}]
   * @param {Object} [data.values={}]
   * @param {Object} [data.errors={}]
   * @param {Array} [data.errorList=[]]
   * @param {string} [data.lastModifiedDate='Not available']
   * @param {Array} [data.schemeOptions=[]]
   * @param {string|null} [data.backUrl]
   * @param {string|null} [data.notification]
   */
  constructor (data = {}) {
    const schemeOptions = toCheckboxOptions(data.schemeOptions).map((option) => ({
      ...option,
      ...(option.value === toOptionValue(NOT_SCHEME_SPECIFIC) ? { divider: 'or' } : {})
    }))

    this.values = data.values || {}
    this.errors = data.errors || {}
    this.errorList = data.errorList || []
    this.lastModifiedDate = data.lastModifiedDate || NOT_AVAILABLE
    this.schemeOptions = schemeOptions
    this.schemeYear = String(SCHEME_YEAR)
    this.backUrl = data.backUrl || BACK_URL
    this.formAction = data.formAction || '/create-guidance/upload-guide/metadata'
    this.notification = data.notification || null
    this.pageTitle = titleFor(HEADING, this.errorList)
  }

  /**
   * Create a view model from session data and reference schemes
   *
   * When a staged document's parsed items are supplied, they are used
   * to populate the title and last modified date - but a title already in
   * the session (`values.guideTitle`) always takes precedence over the
   * parsed title: the user's own edit, or the chosen guide's title for a
   * new version of it. The version number is the user's to enter: it is
   * never filled in from the document.
   *
   * @param {Object} [options]
   * @param {Object} [options.values={}] - Session-saved metadata
   * @param {Object|null} [options.stagedDocument=null] - Minimal-parse staged
   *   document status, see StagedDocumentStatusModel in
   *   services/staged-documents.js
   * @param {Array} [options.schemeOptions=[]]
   * @param {string|null} [options.notification=null]
   * @param {string|null} [options.backUrl=null]
   * @param {string|null} [options.formAction=null]
   */
  static fromSession ({
    values = {},
    stagedDocument = null,
    schemeOptions = [],
    notification = null,
    backUrl = null,
    formAction = null
  } = {}) {
    return new GuideDetailsViewModel({
      values: {
        guideTitle: values.guideTitle ?? stagedDocument?.title ?? '',
        versionNumber: values.versionNumber ?? '',
        sourceLink: values.sourceLink ?? '',
        schemes: values.schemes ? toOptionValues(values.schemes) : ''
      },
      lastModifiedDate: values.lastModifiedDate ||
        formatStagedDocumentDate(stagedDocument?.lastModified) ||
        NOT_AVAILABLE,
      schemeOptions,
      notification,
      backUrl,
      formAction
    })
  }

  /**
   * Create a view model from Joi validation error
   *
   * @param {Object} payload - Submitted form values to redisplay
   * @param {Object} err - Joi validation error
   * @param {Object} [options]
   * @param {Array} [options.schemeOptions=[]]
   * @param {Object|null} [options.stagedDocument=null] - Minimal-parse staged
   *   document status, used to keep the last modified date populated when
   *   redisplaying the form after a validation failure
   */
  static fromValidationError (
    payload,
    err,
    {
      schemeOptions = [],
      stagedDocument = null,
      backUrl = null,
      formAction = null
    } = {}
  ) {
    const { errors, errorList } = mapValidationError(err, FIELD_HREF_MAP)

    return new GuideDetailsViewModel({
      values: payload,
      errors,
      errorList,
      lastModifiedDate: formatStagedDocumentDate(stagedDocument?.lastModified) ||
        NOT_AVAILABLE,
      schemeOptions,
      backUrl,
      formAction
    })
  }

  page = 'upload-guide-metadata'
}

export {
  GuideDetailsViewModel
}
