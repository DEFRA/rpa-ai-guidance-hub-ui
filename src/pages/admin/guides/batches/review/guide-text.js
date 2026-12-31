/** @import { BatchGuide } from '../../../../../services/guide-batches.js' */

/**
 * @param {BatchGuide} guide
 * @returns {string} Its title, or its file when it has none
 */
function titleOf (guide) {
  return guide.title ?? guide.file
}

/**
 * @param {BatchGuide} guide
 * @returns {string} Its version, after the one it replaces, such as
 *   "1.3 to 2.0"
 */
function versionOf (guide) {
  const replaced = guide.replaces?.versionNumber

  if (!replaced || replaced === guide.versionNumber) {
    return guide.versionNumber
  }

  return `${replaced} to ${guide.versionNumber}`
}

export {
  titleOf,
  versionOf
}
