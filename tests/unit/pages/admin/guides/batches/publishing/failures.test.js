import {
  refusalOf,
  saveFailureOf
} from '../../../../../../../src/pages/admin/guides/batches/publishing/failures.js'
import * as messages from '../../../../../../fixtures/messages.js'

const { FAILURE_MESSAGES, PUBLISHING_MESSAGES } = messages

describe('refusalOf', () => {
  test.each([
    ['guide_changed', PUBLISHING_MESSAGES.guideChanged, PUBLISHING_MESSAGES.checkGuide, false],
    ['expired', PUBLISHING_MESSAGES.expired, PUBLISHING_MESSAGES.uploadAgain, false],
    ['not_started', PUBLISHING_MESSAGES.notStarted, PUBLISHING_MESSAGES.tryAgain, true],
    ['unexpected', PUBLISHING_MESSAGES.notConverted, PUBLISHING_MESSAGES.uploadAgainOrHelp, false]
  ])('explains %s', (reason, why, whatToDo, canRetry) => {
    const guide = { replaces: { guideId: 'guide-1' } }

    expect(refusalOf(guide, reason)).toEqual({ why, whatToDo, canRetry })
  })

  test('explains a link taken by another guide', () => {
    expect(refusalOf({ replaces: null }, 'guide_changed').why)
      .toBe(PUBLISHING_MESSAGES.guideAdded)
  })
})

describe('saveFailureOf', () => {
  test.each([
    ['not_started', PUBLISHING_MESSAGES.notStarted, PUBLISHING_MESSAGES.tryAgain, true],
    ['overtaken_version', PUBLISHING_MESSAGES.guideChanged, PUBLISHING_MESSAGES.checkGuide, false],
    ['source_missing', PUBLISHING_MESSAGES.expired, PUBLISHING_MESSAGES.uploadAgain, false],
    ['malformed_xml', FAILURE_MESSAGES.damaged, FAILURE_MESSAGES.damagedDetail, false],
    ['index_refused', PUBLISHING_MESSAGES.notConverted, PUBLISHING_MESSAGES.uploadAgainOrHelp, false],
    ['anything_else', PUBLISHING_MESSAGES.notSaved, PUBLISHING_MESSAGES.tryAgainOrHelp, true]
  ])('explains %s', (code, why, whatToDo, canRetry) => {
    expect(saveFailureOf(code)).toEqual({ why, whatToDo, canRetry })
  })
})
