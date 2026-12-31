import { UPLOAD_URL, guideDetailsUrlOf } from '../../urls.js'
import { titleOf, versionOf } from './guide-text.js'

/** @import { BatchGuide } from '../../../../../services/guide-batches.js' */
/** @import { GuideBatch } from '../../../../../services/guide-batches.js' */

const GROUPS = Object.freeze([
  {
    action: 'new',
    heading: 'New guides',
    one: 'new guide',
    many: 'new guides',
    isPreselected: true
  },
  {
    action: 'update',
    heading: 'New versions of guides in the hub',
    one: 'new version',
    many: 'new versions',
    isPreselected: true
  },
  {
    action: 'already_held',
    heading: 'Already in the hub at the same version',
    one: 'already in the hub at the same version',
    many: 'already in the hub at the same version',
    isPreselected: false
  }
])

const HEADING = 'Choose the guides to publish'

const REVIEW_MESSAGES = Object.freeze({
  noneSelected: 'Select at least one guide to publish'
})

/**
 * @typedef {Object} GuideRow
 * @property {string} fileId
 * @property {string} inputId - Its checkbox's
 * @property {string} title
 * @property {string} file
 * @property {string} version
 * @property {string} url - Its details
 * @property {boolean} isPublished - Already, from this zip file
 * @property {boolean} isSelected
 */

/**
 * @typedef {Object} GuideGroup
 * @property {string} caption
 * @property {string} summary - How many there are, such as "4 new guides"
 * @property {GuideRow[]} rows
 */

/**
 * View model for the guides in a zip file with no problems.
 */
class ReviewViewModel {
  /**
   * @param {GuideBatch} batch
   */
  constructor (batch) {
    this.groups = GROUPS
      .map((group) => _groupOf(group, batch))
      .filter((group) => group.rows.length)

    this.guideCount = batch.guides.length

    this.publishable = this.groups
      .flatMap((group) => group.rows)
      .filter((row) => !row.isPublished)

    this.selectedCount = this.publishable
      .filter((row) => row.isSelected)
      .length
  }

  /**
   * The page again, when it was sent with no guides selected.
   *
   * @param {GuideBatch} batch
   * @returns {ReviewViewModel}
   */
  static withNoneSelected (batch) {
    const viewModel = new ReviewViewModel(batch)

    viewModel.publishable.forEach((row) => { row.isSelected = false })
    viewModel.selectedCount = 0
    viewModel.errorMessage = REVIEW_MESSAGES.noneSelected
    viewModel.pageTitle = `Error: ${viewModel.heading}`

    viewModel.errorList = [{
      text: REVIEW_MESSAGES.noneSelected,
      href: `#${viewModel.publishable[0]?.inputId}`
    }]

    return viewModel
  }

  heading = HEADING
  pageTitle = HEADING
  errorMessage = null
  errorList = []
  page = 'review bulk upload'
  uploadUrl = UPLOAD_URL
}

/**
 * @private
 * @returns {GuideGroup}
 */
function _groupOf (group, batch) {
  const guides = batch.guides.filter((guide) => guide.action === group.action)
  const count = guides.length

  return {
    caption: `${group.heading} (${count})`,
    summary: `${count} ${count === 1 ? group.one : group.many}`,
    rows: guides.map((guide) => _rowOf(guide, batch, group))
  }
}

/**
 * @private
 * @param {BatchGuide} guide
 * @returns {GuideRow}
 */
function _rowOf (guide, batch, group) {
  const isPublished = Boolean(guide.guideId)

  return {
    fileId: guide.fileId,
    inputId: `guide-${guide.fileId}`,
    title: titleOf(guide),
    file: guide.file,
    version: versionOf(guide),
    url: guideDetailsUrlOf(batch.fileId, guide.fileId),
    isPublished,
    isSelected: !isPublished && group.isPreselected
  }
}

export {
  REVIEW_MESSAGES,
  ReviewViewModel
}
