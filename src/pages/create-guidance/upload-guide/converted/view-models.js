/**
 * View model for the confirmation that a guide has been converted.
 */
class ConvertedViewModel {
  /**
   * @param {Object} data
   * @param {string} data.guideTitle - The title the user gave the guide
   * @param {boolean} data.isNewVersion - Whether it is a new version of a
   *   guide, which is live at once, rather than a new guide's draft
   * @param {string|null} [data.guideId] - The guide, to open it by
   */
  constructor ({ guideTitle, isNewVersion, guideId = null }) {
    this.guideTitle = guideTitle
    this.isNewVersion = isNewVersion
    // Null when the guide's id is not known: the page then offers no way to
    // view it, rather than a button that goes nowhere.
    this.guideUrl = guideId ? `/guides/${encodeURIComponent(guideId)}` : null
  }

  pageTitle = 'Guidance converted'
  page = 'upload-guide-converted'
}

export {
  ConvertedViewModel
}
