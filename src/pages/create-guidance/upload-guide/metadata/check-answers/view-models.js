import { mapValidationError, titleFor } from '../../../form-errors.js'
import { buildGuideSummaryCards, buildNewOrUpdateCard } from '../../../guide-summary.js'

const BACK_URL = '/create-guidance/upload-guide/metadata/purpose'
const CONVERTING_URL = '/create-guidance/upload-guide/converting'
const HUB_URL = '/hub'
const METADATA_URL = '/create-guidance/upload-guide/metadata'
const PURPOSE_URL = '/create-guidance/upload-guide/metadata/purpose'
const HEADING = 'Check the details before you convert'

const FIELD_HREF_MAP = {
  guideTitle: `${METADATA_URL}?from=check`,
  versionNumber: `${METADATA_URL}?from=check`,
  schemes: `${METADATA_URL}?from=check`,
  owner: `${PURPOSE_URL}?from=check`,
  goal: `${PURPOSE_URL}?from=check`,
  requirements: `${PURPOSE_URL}?from=check`,
  systems: `${PURPOSE_URL}?from=check`,
  audience: `${PURPOSE_URL}?from=check`
}

/**
 * CheckAnswersViewModel - Summary of everything captured across the
 * metadata screens.
 */
class CheckAnswersViewModel {
  /**
   * @param {Object} [data={}]
   * @param {string|null} [data.newVersionOf] - The title of the guide the
   *   upload is a new version of; null for a new guide
   * @param {Object} [data.guideDetailsCard]
   * @param {Object} [data.ownerPurposeCard]
   * @param {boolean} [data.readOnly] - Whether the answers were submitted, so
   *   can no longer change
   * @param {string} [data.backUrl]
   * @param {Array<{text: string, href: string}>} [data.errorList]
   */
  constructor (data = {}) {
    this.newVersionOf = data.newVersionOf ?? null
    this.readOnly = data.readOnly ?? false
    this.newOrUpdateCard = buildNewOrUpdateCard(this.newVersionOf, this.readOnly)
    this.guideDetailsCard = data.guideDetailsCard || {}
    this.ownerPurposeCard = data.ownerPurposeCard || {}
    this.backUrl = data.backUrl || (this.readOnly ? CONVERTING_URL : BACK_URL)
    this.hubUrl = HUB_URL
    this.errorList = data.errorList || []
    this.pageTitle = titleFor(HEADING, this.errorList)
  }

  /**
   * Build the summary rows from session metadata and the staged document
   */
  static fromSession (sessionData = {}) {
    return new CheckAnswersViewModel({
      ...buildGuideSummaryCards(sessionData),
      newVersionOf: sessionData.newVersionOf,
      readOnly: sessionData.readOnly
    })
  }

  /**
   * Build the summary view for a conversion the API refused, adding the
   * error summary above the summary cards.
   *
   * @param {Object} data - A view model built by `fromSession`
   * @param {string} message - Why it was refused, and what to do about it
   * @param {string} href - Where the user can do it
   */
  static fromSubmissionError (data, message, href) {
    return new CheckAnswersViewModel({
      ...data,
      errorList: [{ text: message, href }]
    })
  }

  /**
   * Build the summary view for a Joi re-validation failure, keeping the
   * summary cards from `fromSession` and adding the error summary above
   * them.
   *
   * @param {Object} sessionData - Same shape as `fromSession`'s argument
   * @param {{details: Array<{path: Array<string>, message: string}>}} err - Joi validation error
   */
  static fromValidationError (sessionData, err) {
    const { errorList } = mapValidationError(err, FIELD_HREF_MAP)
    const { guideDetailsCard, ownerPurposeCard, newVersionOf } = CheckAnswersViewModel.fromSession(sessionData)

    return new CheckAnswersViewModel({ guideDetailsCard, ownerPurposeCard, newVersionOf, errorList })
  }

  page = 'upload-guide-metadata'
}

export {
  CheckAnswersViewModel
}
