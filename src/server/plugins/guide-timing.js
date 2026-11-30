/**
 * @module How long a guide's page took: in all, in reading the guide and the
 * user's settings, and in the rest: everything else the service did for the
 * request, such as checking the user's session and making the page. Signing
 * in is not part of it: an expired session is redirected before the handler
 * runs, so that response is not timed. Its view is rendered after the handler
 * returns, so only the finished response knows the whole time.
 */

import { statusCodes } from '../../constants/status-codes.js'
import { METRICS } from '../../constants/metrics.js'
import { durationMetric } from '../../infra/metrics.js'

/**
 * Records a guide page's times, for a page that was shown. The handler says
 * it served a guide by leaving `request.app.guideTiming`.
 *
 * @param {import('@hapi/hapi').Request} request
 */
function recordGuideTiming (request) {
  const timing = request.app.guideTiming

  if (!timing) {
    return
  }

  if (request.response?.statusCode !== statusCodes.HTTP_STATUS_OK) {
    return
  }

  const totalMs = request.info.responded - request.info.received
  const dimensions = { Format: timing.format }

  durationMetric(METRICS.GUIDE_PAGE_DURATION, totalMs, dimensions)
  durationMetric(METRICS.GUIDE_CONTENT_FETCH_DURATION, timing.fetchMs)
  durationMetric(
    METRICS.GUIDE_RENDER_DURATION,
    Math.max(totalMs - timing.fetchMs, 0),
    dimensions
  )
}

const guideTiming = {
  plugin: {
    name: 'guide-timing',
    register (server) {
      server.events.on('response', recordGuideTiming)
    }
  }
}

export {
  guideTiming
}
