import { UPLOAD_URL } from '../urls.js'

/** @import { CheckingProgress } from './progress.js' */

const CHECKING_VIEW = 'admin/guides/checking/page.njk'

// 30 minutes: a batch can have 100 documents, checked one at a time.
const POLL_LIMIT_MS = 1800000

// Documents can be checked in well under a second each.
const POLL_INTERVAL_MS = 1000

/**
 * View model for the "Checking your upload" page. It is only shown while
 * an upload is checked: polling adds how that ends.
 */
class CheckingViewModel {
  /**
   * @param {string} url - The page's own address
   * @param {CheckingProgress} progress
   */
  constructor (url, progress) {
    this.checkUrl = url
    this.pollUrl = `${url}/status`
    this.pollLimitMs = POLL_LIMIT_MS
    this.pollIntervalMs = POLL_INTERVAL_MS
    this.uploadUrl = UPLOAD_URL

    this.label = progress.label
    this.percentage = progress.percentage
  }

  pageTitle = 'Checking your upload'
  page = 'checking bulk upload'
}

export {
  CHECKING_VIEW,
  CheckingViewModel,
  POLL_INTERVAL_MS,
  POLL_LIMIT_MS
}
