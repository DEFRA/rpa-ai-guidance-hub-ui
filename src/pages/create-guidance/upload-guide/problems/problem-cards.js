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

const CARD_BUILDERS = Object.freeze({
  unsupported_picture: _pictureCard
})

/**
 * Build a card for each kind of error, leaving out codes with no card.
 *
 * @param {Object[]} problems
 * @returns {Object[]}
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
 * Build one card for all unsupported pictures, whatever their format.
 *
 * @private
 * @param {Object[]} problems
 * @returns {Object}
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
 * List each section once, in guide order, with its total number of pictures.
 *
 * @private
 * @param {Object[]} problems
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
 * Name a section, e.g. "section 3, ‘Work the anomaly’".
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
 * Order section numbers: 2 before 10, 3 before 3.1, 10 before A.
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
 * Order one part of two section numbers: missing, then numbers, then letters.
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
