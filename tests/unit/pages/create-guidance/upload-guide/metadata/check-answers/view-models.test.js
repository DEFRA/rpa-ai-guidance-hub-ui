import { CheckAnswersViewModel } from '../../../../../../../src/pages/create-guidance/upload-guide/metadata/check-answers/view-models.js'

describe('CheckAnswersViewModel', () => {
  test('fromSession() builds two summary cards from the saved answers', () => {
    const viewModel = CheckAnswersViewModel.fromSession({
      metadata: {
        guideTitle: 'A title',
        versionNumber: '2.0',
        schemes: ['Sustainable Farming Incentive (SFI)', 'Not scheme-specific'],
        owner: 'owner@example.com',
        goal: 'A purpose',
        requirements: 'Training',
        systems: ['CRM', 'legacy'],
        audience: ['Processor']
      },
      stagedDocument: {
        version: '1.2',
        lastModified: '2026-06-29T10:00:00.000Z'
      }
    })

    expect(viewModel.guideDetailsCard).toEqual({
      title: { text: "The guide's details" },
      actions: {
        items: [{
          text: 'Change',
          href: '/create-guidance/upload-guide/metadata?from=check',
          visuallyHiddenText: "the guide's details"
        }]
      },
      rows: [
        { key: { text: 'Guidance title' }, value: { text: 'A title' } },
        { key: { text: 'Version number' }, value: { text: '2.0' } },
        { key: { text: 'SharePoint link' }, value: { text: 'Not provided' } },
        { key: { text: 'Last modified date' }, value: { text: '29 June 2026' } },
        { key: { text: 'Scheme year' }, value: { text: '2026' } },
        {
          key: { text: 'Scheme' },
          value: {
            text: 'Sustainable Farming Incentive (SFI), Not scheme-specific'
          }
        }
      ]
    })

    expect(viewModel.ownerPurposeCard).toEqual({
      title: { text: 'Owner and purpose' },
      actions: {
        items: [{
          text: 'Change',
          href: '/create-guidance/upload-guide/metadata/purpose?from=check',
          visuallyHiddenText: 'the owner and purpose'
        }]
      },
      rows: [
        { key: { text: 'Owner email' }, value: { text: 'owner@example.com' } },
        { key: { text: 'Purpose of guidance' }, value: { text: 'A purpose' } },
        {
          key: { text: 'Required knowledge and training' },
          value: { text: 'Training' }
        },
        { key: { text: 'Systems' }, value: { text: 'CRM, legacy' } },
        { key: { text: 'Who is this guidance for?' }, value: { text: 'Processor' } }
      ]
    })

    expect(viewModel.backUrl).toBe('/create-guidance/upload-guide/metadata/purpose')
    expect(viewModel.hubUrl).toBe('/hub')
    expect(viewModel.pageTitle).toBe('Check the details before you convert')
  })

  test('fromSession() falls back to "Not provided" when fields are empty', () => {
    const viewModel = CheckAnswersViewModel.fromSession()

    expect(viewModel.guideDetailsCard.rows[0].value.text).toBe('Not provided')
    expect(viewModel.guideDetailsCard.rows[1].value.text).toBe('Not provided')
    expect(viewModel.guideDetailsCard.rows[2].value.text).toBe('Not provided')
    expect(viewModel.guideDetailsCard.rows[3].value.text).toBe('Not provided')
    expect(viewModel.guideDetailsCard.rows[4].value.text).toBe('2026')
    expect(viewModel.guideDetailsCard.rows[5].value.text).toBe('Not provided')

    expect(viewModel.ownerPurposeCard.rows[0].value.text).toBe('Not provided')
    expect(viewModel.ownerPurposeCard.rows[1].value.text).toBe('Not provided')
    expect(viewModel.ownerPurposeCard.rows[2].value.text).toBe('Not provided')
    expect(viewModel.ownerPurposeCard.rows[3].value.text).toBe('Not provided')
    expect(viewModel.ownerPurposeCard.rows[4].value.text).toBe('Not provided')
  })

  test('fromSubmissionError() attaches an error message and the link target it is given', () => {
    const initial = CheckAnswersViewModel.fromSession()
    const errored = CheckAnswersViewModel.fromSubmissionError(
      initial,
      'The document could not be converted. Try again.',
      '#convert-document'
    )

    expect(errored.errorList).toEqual([
      {
        text: 'The document could not be converted. Try again.',
        href: '#convert-document'
      }
    ])
  })

  test('fromSubmissionError() says "Error: " first in the page title', () => {
    const errored = CheckAnswersViewModel.fromSubmissionError(
      CheckAnswersViewModel.fromSession(),
      'The document could not be converted. Try again.'
    )

    expect(errored.pageTitle).toBe('Error: Check the details before you convert')
  })

  test('fromValidationError() says "Error: " first in the page title', () => {
    const err = {
      details: [{ path: ['owner'], message: 'Enter an email address' }]
    }

    const viewModel = CheckAnswersViewModel.fromValidationError({ metadata: { guideTitle: 'A title', owner: '' } }, err)

    expect(viewModel.pageTitle).toBe('Error: Check the details before you convert')
  })

  test('fromValidationError() keeps the summary cards and maps errors back to their screen', () => {
    const err = {
      details: [
        { path: ['schemes'], message: 'Select at least one scheme this guidance relates to' },
        { path: ['owner'], message: 'Enter an email address' }
      ]
    }

    const viewModel = CheckAnswersViewModel.fromValidationError({
      metadata: { guideTitle: 'A title', schemes: ['retired-scheme'], owner: '' }
    }, err)

    expect(viewModel.errorList).toEqual([
      {
        text: 'Select at least one scheme this guidance relates to',
        href: '/create-guidance/upload-guide/metadata?from=check'
      },
      {
        text: 'Enter an email address',
        href: '/create-guidance/upload-guide/metadata/purpose?from=check'
      }
    ])
    expect(viewModel.guideDetailsCard.rows[0].value.text).toBe('A title')
  })

  test('constructor defaults when initialized with no arguments', () => {
    const viewModel = new CheckAnswersViewModel()

    expect(viewModel.guideDetailsCard).toEqual({})
    expect(viewModel.ownerPurposeCard).toEqual({})
    expect(viewModel.errorList).toEqual([])
  })
})
