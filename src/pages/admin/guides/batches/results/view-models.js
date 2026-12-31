import { GUIDE_MANAGEMENT_URL } from '../../urls.js'
import { titleOf } from '../review/guide-text.js'

/** @import { BatchGuide } from '../../../../../services/guide-batches.js' */
/** @import { Publishing } from '../publishing/get-publishing.js' */
/** @import { UnpublishedGuide } from '../publishing/get-publishing.js' */

const CHANGES = Object.freeze({
  new: 'New guide',
  update: 'New version',
  already_held: 'Same version, published again'
})

/**
 * @typedef {Object} PublishedRow
 * @property {string} title
 * @property {string} url
 * @property {string} version
 * @property {string} change
 */

/**
 * @typedef {Object} UnpublishedRow
 * @property {string} title
 * @property {string} file
 * @property {string} why
 * @property {string} whatToDo
 */

/**
 * View model for what came of publishing guides from a zip file.
 */
class ResultsViewModel {
  /**
   * @param {Publishing} publishing
   */
  constructor (publishing) {
    const { published, unpublished } = publishing

    this.published = published.map(_publishedRowOf)
    this.unpublished = unpublished.map(_unpublishedRowOf)

    this.retryCount = unpublished
      .filter(({ failure }) => failure.canRetry)
      .length

    this.pageTitle = _headingOf(published.length, publishing.counts.total)
  }

  page = 'bulk upload results'
  guideManagementUrl = GUIDE_MANAGEMENT_URL
}

/**
 * @private
 */
function _headingOf (count, total) {
  const guides = total === 1 ? 'guide' : 'guides'

  if (count === total) {
    return `${total} ${guides} published`
  }

  return `${count} of ${total} ${guides} published`
}

/**
 * @private
 * @param {BatchGuide} guide
 * @returns {PublishedRow}
 */
function _publishedRowOf (guide) {
  return {
    title: titleOf(guide),
    url: `/guides/${encodeURIComponent(guide.guideId)}`,
    version: guide.versionNumber,
    change: CHANGES[guide.action]
  }
}

/**
 * @private
 * @param {UnpublishedGuide} unpublished
 * @returns {UnpublishedRow}
 */
function _unpublishedRowOf (unpublished) {
  const { guide, failure } = unpublished

  return {
    title: titleOf(guide),
    file: guide.file,
    why: failure.why,
    whatToDo: failure.whatToDo
  }
}

export {
  ResultsViewModel
}
