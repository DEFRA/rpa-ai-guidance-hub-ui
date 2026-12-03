/**
 * @module CloudWatch metrics, through CDP's metrics library. The only place
 * the service emits one, so a test can see what was asked for without
 * reaching into the library.
 */

import { Metrics } from '@defra/cdp-metrics'

import { createLogger } from './logging/logger.js'

const metrics = new Metrics(createLogger())

/**
 * Counts one use of something. Not waited for: the library sends each metric
 * itself and logs, rather than throws, when it can't.
 *
 * @param {string} name - One of METRICS
 * @param {Record<string, string>} [dimensions]
 */
function countMetric (name, dimensions = {}) {
  metrics.counter(name, 1, dimensions)
}

/**
 * Records how long something took, to the millisecond. Not waited for, as
 * `countMetric`.
 *
 * @param {string} name - One of METRICS
 * @param {number} ms
 * @param {Record<string, string>} [dimensions]
 */
function durationMetric (name, ms, dimensions = {}) {
  metrics.millis(name, Math.round(ms), dimensions)
}

export {
  countMetric,
  durationMetric
}
