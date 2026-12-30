import { ManifestProblemsViewModel } from '../../../../../../../src/pages/admin/guides/batches/problems/manifest-problems.js'
import { batchProblemResponse } from '../../../../../../fixtures/guidance-api.js'

describe('ManifestProblemsViewModel', () => {
  test('drops the guide number where a file is named', () => {
    const problem = batchProblemResponse({
      message: 'Guide 12: must be an email address'
    })

    const { rows } = new ManifestProblemsViewModel([problem])

    expect(rows).toEqual([{
      file: 'Late claims.docx',
      detail: 'Owner',
      message: 'Must be an email address'
    }])
  })

  test('keeps the guide number where no file is named', () => {
    const problem = batchProblemResponse({
      message: 'Guide 12: Field required',
      file: null,
      field: 'file'
    })

    const { rows } = new ManifestProblemsViewModel([problem])

    expect(rows[0].message).toBe('Guide 12: Field required')
  })

  test.each([
    ['invalid_details', 'manifest.json'],
    ['invalid_zip', 'Zip file']
  ])('says where %s is with no file named', (code, file) => {
    const problem = batchProblemResponse({ code, file: null, field: null })

    const { rows } = new ManifestProblemsViewModel([problem])

    expect(rows[0].file).toBe(file)
  })

  test('names a detail it does not know as given', () => {
    const problem = batchProblemResponse({ field: 'colour' })

    const { rows } = new ManifestProblemsViewModel([problem])

    expect(rows[0].detail).toBe('colour')
  })

  test.each([
    [['invalid_zip'], 'There is a problem with the zip file'],
    [['invalid_zip', 'file_missing'], 'There is a problem with the manifest'],
    [['unexpected'], 'Your upload could not be checked'],
    [[], 'Your upload could not be checked']
  ])('heads %j as "%s"', (codes, heading) => {
    const problems = codes.map((code) => batchProblemResponse({ code }))

    expect(new ManifestProblemsViewModel(problems).heading).toBe(heading)
  })
})
