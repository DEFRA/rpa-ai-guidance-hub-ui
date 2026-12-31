import { NOT_SCHEME_SPECIFIC } from '../../../../../../services/reference-data.js'
import * as guideSummary from '../../../../../create-guidance/guide-summary.js'
import * as viewHelpers from '../../../../../create-guidance/upload-guide/metadata/view-helpers.js'
import { reviewUrlOf } from '../../../urls.js'
import { titleOf, versionOf } from '../guide-text.js'

/** @import { BatchGuide } from '../../../../../../services/guide-batches.js' */
/** @import { ReferenceOption } from '../../../../../../services/reference-data.js' */

const { buildSummaryCard, buildSummaryRow } = viewHelpers

/**
 * @typedef {Object} ReferenceOptions
 * @property {ReferenceOption[]} schemes
 * @property {ReferenceOption[]} systems
 * @property {ReferenceOption[]} audience
 */

/**
 * @typedef {Object} DetailsOptions
 * @property {string} fileId - The zip file's
 * @property {ReferenceOptions} referenceOptions - To show short labels
 */

/**
 * View model for one guide's details, which only a new manifest can change.
 */
class GuideDetailsViewModel {
  /**
   * @param {BatchGuide} guide
   * @param {DetailsOptions} options
   */
  constructor (guide, options) {
    const { fileId, referenceOptions } = options

    this.pageTitle = titleOf(guide)
    this.reviewUrl = reviewUrlOf(fileId)

    this.cards = [
      _versionCardOf(guide),
      _detailsCardOf(guide, referenceOptions),
      guideSummary.buildOwnerPurposeCard({
        metadata: guide.metadata,
        referenceOptions,
        changeHref: null
      })
    ]
  }

  page = 'bulk upload guide details'
}

/**
 * @private
 */
function _versionCardOf (guide) {
  return buildSummaryCard({
    title: 'New guide or new version',
    rows: [
      buildSummaryRow('This document is', _kindOf(guide)),
      buildSummaryRow('Version', versionOf(guide))
    ]
  })
}

/**
 * @private
 */
function _kindOf (guide) {
  if (!guide.replaces) {
    return 'A new guide'
  }

  const replacedTitle = guide.replaces.title ?? titleOf(guide)

  if (guide.action === 'already_held') {
    return `The same version of ‘${replacedTitle}’ as the hub has already`
  }

  return `A new version of ‘${replacedTitle}’`
}

/**
 * @private
 */
function _detailsCardOf (guide, referenceOptions) {
  return buildSummaryCard({
    title: 'The guide’s details',
    rows: [
      buildSummaryRow('Guidance title', titleOf(guide)),
      buildSummaryRow('File', guide.file),
      buildSummaryRow('SharePoint link', guide.sourceLink),
      buildSummaryRow('Scheme', _schemesOf(guide, referenceOptions))
    ]
  })
}

/**
 * @private
 */
function _schemesOf (guide, referenceOptions) {
  const { schemes } = guide.metadata

  if (!schemes?.length) {
    return NOT_SCHEME_SPECIFIC
  }

  return guideSummary.labelsOrNotProvided(schemes, referenceOptions.schemes)
}

export {
  GuideDetailsViewModel
}
