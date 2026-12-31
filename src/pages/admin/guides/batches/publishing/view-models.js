import { countsPassed, progressOf } from '../../checking/progress.js'
import { POLL_INTERVAL_MS, POLL_LIMIT_MS } from '../../checking/view-models.js'
import { UPLOAD_URL, publishingUrlOf } from '../../urls.js'

/** @import { ProgressCounts } from '../../../../../services/guide-batches.js' */
/** @import { CheckingProgress, ProgressStep } from '../../checking/progress.js' */
/** @import { Publishing } from './get-publishing.js' */

const PERCENT = 100

/**
 * @param {Publishing} publishing
 * @returns {CheckingProgress}
 */
function publishingProgressOf (publishing) {
  const passed = countsPassed(publishing.counts).map(_guidesStep)

  if (!publishing.isFinished) {
    return progressOf({ ..._guidesStep(publishing.counts), passed })
  }

  return progressOf({
    percentage: PERCENT,
    label: 'Publishing finished',
    passed,
    isComplete: true
  })
}

/**
 * @private
 * @param {ProgressCounts} counts
 * @returns {ProgressStep}
 */
function _guidesStep (counts) {
  const { done, total } = counts

  return {
    percentage: Math.floor((done / total) * PERCENT),
    label: `Publishing guides: ${done} of ${total} done`
  }
}

/**
 * View model for the "Publishing your guides" page. It is only shown while
 * guides are published: polling adds how that ends.
 */
class PublishingViewModel {
  /**
   * @param {string} fileId - The zip file's
   * @param {Publishing} publishing
   */
  constructor (fileId, publishing) {
    const { label, percentage } = publishingProgressOf(publishing)

    this.checkUrl = publishingUrlOf(fileId)
    this.pollUrl = `${this.checkUrl}/status`
    this.label = label
    this.percentage = percentage
  }

  pageTitle = 'Publishing your guides'
  page = 'publishing bulk upload'
  pollLimitMs = POLL_LIMIT_MS
  pollIntervalMs = POLL_INTERVAL_MS
  uploadUrl = UPLOAD_URL
}

export {
  PublishingViewModel,
  publishingProgressOf
}
