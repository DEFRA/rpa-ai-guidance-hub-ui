/**
 * What the problems page says of each problem, named once, so that one test
 * holds their words and the rest name them. A step's HTML only bolds the
 * names of Word's menus and buttons.
 */
const PROBLEM_MESSAGES = Object.freeze({
  pictureHeading: 'Some pictures need replacing',
  pictureSummary: 'The Hub cannot read one or more pictures in your document. You need to replace them.',
  pictureLookFor: 'Look for screenshots with a box, arrow or other shape drawn on them.',
  pictureFixIntro: 'Do this for each of these pictures:',
  pictureSteps: Object.freeze([
    'In your Word document, right-click the picture and select <strong>Copy</strong>.',
    'Click on the line below the picture.',
    'On the <strong>Home</strong> tab, select the arrow under <strong>Paste</strong>, then <strong>Paste Special</strong>.',
    'Select <strong>Picture (PNG)</strong>, then <strong>OK</strong>.',
    'Check the new picture looks the same, then delete the original.'
  ]),
  picturesIn: (count, section) => {
    const pictures = count === 1 ? '1 picture' : `${count} pictures`

    return `${pictures} in ${section}`
  },
  pictureUploadAgain: 'Save your document and upload it again.',
  pictureOthersOne: 'If it still does not upload, do the same for the other pictures in this section.',
  pictureOthersMany: 'If it still does not upload, do the same for the other pictures in these sections.'
})

/**
 * One card on the problems page: what stopped the upload, where in the guide,
 * and how to fix it.
 *
 * @typedef {Object} ProblemCard
 * @property {string} heading
 * @property {string} summary - What the page says first, of this problem
 * @property {string[]} places - Each section and how many are in it, as
 *   "3 pictures in section 3, ‘Paying’"
 * @property {string} lookFor - What to look for in those sections
 * @property {{intro: string, steps: string[], after: string[]}} fix - What to
 *   do: an introduction, numbered steps as HTML, then what follows them
 */

/**
 * Each code this page can describe, with how its problems become one card.
 * A code not here is left out, so a new one from the API cannot break it.
 */
const CARD_BUILDERS = Object.freeze({
  unsupported_picture: _pictureCard
})

/**
 * The cards for what stopped a conversion. Only errors stopped it, so
 * anything else is left out; so is any code this page cannot describe.
 *
 * @param {import('../../../../services/staged-documents.js').ProblemModel[]} problems
 * @returns {ProblemCard[]}
 */
function problemCardsOf (problems) {
  const errors = problems.filter((problem) => problem.severity === 'error')

  return Object.entries(CARD_BUILDERS)
    .map(([code, build]) => {
      const ofCode = errors.filter((problem) => problem.code === code)

      return ofCode.length ? build(ofCode) : null
    })
    .filter(Boolean)
}

/**
 * One card for every unsupported picture, whatever its format: the API gives
 * one problem per format, which the page never names: most authors would
 * not know them.
 *
 * @private
 * @param {import('../../../../services/staged-documents.js').ProblemModel[]} problems
 * @returns {ProblemCard}
 */
function _pictureCard (problems) {
  const places = _placesOf(problems)

  return {
    heading: PROBLEM_MESSAGES.pictureHeading,
    summary: PROBLEM_MESSAGES.pictureSummary,
    places,
    lookFor: PROBLEM_MESSAGES.pictureLookFor,
    fix: {
      intro: PROBLEM_MESSAGES.pictureFixIntro,
      steps: PROBLEM_MESSAGES.pictureSteps,
      after: [
        PROBLEM_MESSAGES.pictureUploadAgain,
        places.length > 1 ? PROBLEM_MESSAGES.pictureOthersMany : PROBLEM_MESSAGES.pictureOthersOne
      ]
    }
  }
}

/**
 * Every section the pictures are in, once each, in the guide's order, with how
 * many it has. The API gives each format's count in each of its sections.
 *
 * @private
 * @param {import('../../../../services/staged-documents.js').ProblemModel[]} problems
 * @returns {string[]}
 */
function _placesOf (problems) {
  const byPlace = new Map()

  for (const location of problems.flatMap((problem) => problem.locations)) {
    const place = _placeOf(location)
    const found = byPlace.get(place) ?? { sectionNumber: location.sectionNumber, count: 0 }

    found.count += location.count
    byPlace.set(place, found)
  }

  return [...byPlace.entries()]
    .sort(([, first], [, second]) => _compareSectionNumbers(first.sectionNumber, second.sectionNumber))
    .map(([place, found]) => PROBLEM_MESSAGES.picturesIn(found.count, place))
}

/**
 * A section as the page names it: "section 3, ‘Work the anomaly’". The
 * heading's own full stop is dropped, as the quotes end it.
 *
 * @private
 * @param {{sectionNumber: string, sectionHeading: string}} location
 * @returns {string}
 */
function _placeOf (location) {
  const heading = location.sectionHeading.trim().replace(/\.$/, '')

  return `section ${location.sectionNumber}, ‘${heading}’`
}

/**
 * Orders section numbers as the guide does: 2 before 10, 3 before 3.1, and
 * appendices, lettered, after every numbered section: 10 before A.
 *
 * @private
 * @param {string} first
 * @param {string} second
 * @returns {number}
 */
function _compareSectionNumbers (first, second) {
  const firstParts = first.split('.')
  const secondParts = second.split('.')

  for (let index = 0; index < Math.max(firstParts.length, secondParts.length); index++) {
    const difference = _compareParts(firstParts[index], secondParts[index])

    if (difference) {
      return difference
    }
  }

  return 0
}

/**
 * One part of two section numbers: none (a shorter number) first, then
 * numbers by value, then letters A to Z.
 *
 * @private
 * @param {string} [first]
 * @param {string} [second]
 * @returns {number}
 */
function _compareParts (first, second) {
  if (first === undefined || second === undefined) {
    return Number(second === undefined) - Number(first === undefined)
  }

  const firstIsNumber = /^\d+$/.test(first)
  const secondIsNumber = /^\d+$/.test(second)

  if (firstIsNumber && secondIsNumber) {
    return Number(first) - Number(second)
  }

  if (firstIsNumber !== secondIsNumber) {
    return firstIsNumber ? -1 : 1
  }

  return first.localeCompare(second)
}

export {
  PROBLEM_MESSAGES,
  problemCardsOf
}
