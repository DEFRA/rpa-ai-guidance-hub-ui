import { UPLOAD_URL, guideDetailsUrlOf } from '../../urls.js'
import { titleOf, versionOf } from './guide-text.js'

/** @import { BatchGuide } from '../../../../../services/guide-batches.js' */
/** @import { GuideBatch } from '../../../../../services/guide-batches.js' */

const GROUPS = Object.freeze([
  {
    action: 'new',
    heading: 'New guides',
    one: 'is new',
    many: 'are new'
  },
  {
    action: 'update',
    heading: 'New versions of guides in the hub',
    one: 'is a new version',
    many: 'are new versions'
  },
  {
    action: 'already_held',
    heading: 'Already in the hub at the same version',
    one: 'is in the hub already',
    many: 'are in the hub already'
  }
])

const LIST_FORMAT = new Intl.ListFormat('en-GB')

/**
 * @typedef {Object} GuideRow
 * @property {string} title
 * @property {string} file
 * @property {string} version
 * @property {string} url - Its details
 */

/**
 * @typedef {Object} GuideGroup
 * @property {string} caption
 * @property {string} summary - How many there are, such as "4 are new"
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
    this.summary = LIST_FORMAT.format(
      this.groups.map((group) => group.summary)
    )
  }

  pageTitle = 'Choose the guides to publish'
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
    rows: guides.map((guide) => _rowOf(guide, batch.fileId))
  }
}

/**
 * @private
 * @param {BatchGuide} guide
 * @param {string} fileId - The zip file's
 * @returns {GuideRow}
 */
function _rowOf (guide, fileId) {
  return {
    title: titleOf(guide),
    file: guide.file,
    version: versionOf(guide),
    url: guideDetailsUrlOf(fileId, guide.fileId)
  }
}

export {
  ReviewViewModel
}
