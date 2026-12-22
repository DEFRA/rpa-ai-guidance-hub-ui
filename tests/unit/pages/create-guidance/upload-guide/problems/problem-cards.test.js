import { problemCardsOf } from '../../../../../../src/pages/create-guidance/upload-guide/problems/problem-cards.js'
import { PROBLEM_MESSAGES } from '../../../../../fixtures/messages.js'

function picture (format, count, locations) {
  return {
    code: 'unsupported_picture',
    severity: 'error',
    locations: locations.map(([sectionNumber, sectionHeading, count = 1]) => ({ sectionNumber, sectionHeading, count })),
    details: { format, count }
  }
}

describe('problemCardsOf', () => {
  test('describes one picture', () => {
    const cards = problemCardsOf([picture('emf', 1, [['3', 'Work the anomaly.']])])

    expect(cards).toEqual([{
      heading: PROBLEM_MESSAGES.pictureHeading,
      summary: PROBLEM_MESSAGES.pictureSummary,
      places: ['1 picture in section 3, ‘Work the anomaly’'],
      lookFor: PROBLEM_MESSAGES.pictureLookFor,
      fix: {
        intro: PROBLEM_MESSAGES.pictureFixIntro,
        steps: expect.any(Array),
        after: [PROBLEM_MESSAGES.pictureUploadAgain, PROBLEM_MESSAGES.pictureOthersOne]
      }
    }])
  })

  test('bolds only Word names in steps', () => {
    const [card] = problemCardsOf([picture('emf', 1, [['3', 'Work']])])
    const plain = card.fix.steps.map((step) => step.replaceAll(/<\/?strong>/g, ''))

    expect(plain).toEqual(PROBLEM_MESSAGES.pictureSteps)
    expect(card.fix.steps.join('')).not.toMatch(/<(?!\/?strong>)/)
  })

  test('merges every format into one card', () => {
    const cards = problemCardsOf([
      picture('wmf', 3, [['4.2', 'How to claim', 2], ['3.1', 'Who can apply']]),
      picture('emf', 1, [['10', 'Records you must keep']])
    ])

    expect(cards).toHaveLength(1)
    expect(cards[0].fix.after).toContain(PROBLEM_MESSAGES.pictureOthersMany)
  })

  test('lists each section once, in guide order', () => {
    const [card] = problemCardsOf([
      picture('emf', 3, [['10', 'Records'], ['3.1', 'Who can apply', 2]]),
      picture('wmf', 2, [['3.1', 'Who can apply'], ['3', 'Eligibility']])
    ])

    expect(card.places).toEqual([
      '1 picture in section 3, ‘Eligibility’',
      '3 pictures in section 3.1, ‘Who can apply’',
      '1 picture in section 10, ‘Records’'
    ])
  })

  test('lists appendices after numbered sections', () => {
    const [card] = problemCardsOf([
      picture('emf', 5, [['B', 'Forms'], ['10', 'Records'], ['A', 'Rates'], ['2', 'Paying'], ['1', 'Intro']])
    ])

    expect(card.places).toEqual([
      '1 picture in section 1, ‘Intro’',
      '1 picture in section 2, ‘Paying’',
      '1 picture in section 10, ‘Records’',
      '1 picture in section A, ‘Rates’',
      '1 picture in section B, ‘Forms’'
    ])
  })

  test('lists an appendix before its subsections', () => {
    const [card] = problemCardsOf([
      picture('emf', 3, [['A.2', 'Second'], ['A.10', 'Tenth'], ['A', 'Rates']])
    ])

    expect(card.places).toEqual([
      '1 picture in section A, ‘Rates’',
      '1 picture in section A.2, ‘Second’',
      '1 picture in section A.10, ‘Tenth’'
    ])
  })

  test('leaves out warnings', () => {
    const warning = { ...picture('emf', 1, [['1', 'Intro']]), severity: 'warning' }

    expect(problemCardsOf([warning])).toEqual([])
  })

  test('leaves out codes it cannot describe', () => {
    const unknown = { ...picture('emf', 1, [['1', 'Intro']]), code: 'something_new' }

    expect(problemCardsOf([unknown])).toEqual([])
  })
})
