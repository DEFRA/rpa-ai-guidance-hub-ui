import { ChoiceViewModel } from '../../../../../../src/pages/create-guidance/upload-guide/new-or-update/view-model.js'

const QUESTION = 'Is this a new guide, or a new version of one we already have?'

describe('ChoiceViewModel', () => {
  test('titles the page with the question it asks', () => {
    const viewModel = new ChoiceViewModel({ q: '', guides: [] })

    expect(viewModel.heading).toBe(QUESTION)
    expect(viewModel.pageTitle).toBe(QUESTION)
  })

  test('says "Error: " first in the page title, and not in the question, when the answer has errors', () => {
    const viewModel = new ChoiceViewModel({
      q: '',
      guides: [],
      errors: { kind: 'Select whether this is a new guide or a new version of one' },
      errorList: [{ text: 'Select whether this is a new guide or a new version of one', href: '#kind' }]
    })

    expect(viewModel.heading).toBe(QUESTION)
    expect(viewModel.pageTitle).toBe(`Error: ${QUESTION}`)
  })
})
