import { DocumentProblemsViewModel } from '../../../../../../../src/pages/admin/guides/batches/problems/document-problems.js'

function batchOf (guides) {
  return {
    guides,
    problems: guides.map(({ file }) => ({ code: 'unsupported_document', file }))
  }
}

function failedGuide (file, parsingErrorCode) {
  return { file, parsingErrorCode, parsingProblems: [] }
}

describe('DocumentProblemsViewModel', () => {
  test.each([
    ['malformed_xml', '2 documents cannot be opened'],
    ['not_a_zip', '2 files are not Word documents'],
    ['unsupported_content', '2 documents cannot be converted'],
    [null, '2 documents cannot be converted']
  ])('puts documents with %s on one card', (errorCode, heading) => {
    const { cards } = new DocumentProblemsViewModel(batchOf([
      failedGuide('One.docx', errorCode),
      failedGuide('Two.docx', errorCode)
    ]))

    expect(cards).toHaveLength(1)
    expect(cards[0].heading).toBe(heading)
    expect(cards[0].documents.map((each) => each.file))
      .toEqual(['One.docx', 'Two.docx'])
  })

  test('still shows a document missing from the guides', () => {
    const { cards } = new DocumentProblemsViewModel({
      guides: [],
      problems: [{ code: 'unsupported_document', file: 'Lost.docx' }]
    })

    expect(cards[0].documents[0].file).toBe('Lost.docx')
  })
})
