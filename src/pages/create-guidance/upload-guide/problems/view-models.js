const PROBLEMS_URL = '/create-guidance/upload-guide/problems'

// Not the upload form: after a failed save it would go on with the same file.
const START_OVER_URL = `/create-guidance/start-over?returnUrl=${encodeURIComponent(PROBLEMS_URL)}`

/**
 * What the problems page says around its cards, named once, so that one test
 * holds their words and the rest name them.
 */
const PROBLEMS_PAGE_MESSAGES = Object.freeze({
  heading: 'Your guide could not be uploaded',
  introMany: 'The Hub cannot read some things in your document. You need to fix them.',
  whereToLook: 'Where to look',
  howToFix: 'How to fix it',
  uploadAgain: 'Upload your document again',
  help: 'If you still need help, contact the support team.'
})

/**
 * View model for the page that says what stopped a guide's upload.
 */
class ProblemsViewModel {
  /**
   * @param {Object} data
   * @param {import('./problem-cards.js').ProblemCard[]} data.cards
   */
  constructor (data) {
    this.cards = data.cards.map((card, index) => ({ ...card, id: `problem-${index + 1}` }))
    this.messages = PROBLEMS_PAGE_MESSAGES
    this.intro = data.cards.length === 1
      ? data.cards[0].summary
      : PROBLEMS_PAGE_MESSAGES.introMany
    this.uploadUrl = START_OVER_URL

    this.pageTitle = `Error: ${PROBLEMS_PAGE_MESSAGES.heading}`
  }

  page = 'problems'
}

export {
  PROBLEMS_PAGE_MESSAGES,
  ProblemsViewModel
}
