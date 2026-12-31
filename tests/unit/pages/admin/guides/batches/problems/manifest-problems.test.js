import { ManifestProblemsViewModel } from '../../../../../../../src/pages/admin/guides/batches/problems/manifest-problems.js'
import { batchProblemResponse } from '../../../../../../fixtures/guidance-api.js'

describe('ManifestProblemsViewModel', () => {
  test('names the file, the detail and what is wrong', () => {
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

  test.each([
    ['Guide 12: Field required', null, 'Guide 12 in manifest.json'],
    ['Guide 12 must be an object', 'manifest.json', 'Guide 12 in manifest.json'],
    ['defaults: Field required', 'manifest.json', 'Defaults in manifest.json'],
    ['Field required', 'manifest.json', 'manifest.json'],
    ['The file is not a zip file, or is damaged', null, 'Zip file']
  ])('says where "%s" is', (message, file, expected) => {
    const problem = batchProblemResponse({ message, file })

    const { rows } = new ManifestProblemsViewModel([problem])

    expect(rows[0].file).toBe(expected)
  })

  test.each([
    'colour',
    'constructor',
    'toString',
    '__proto__'
  ])('names an unknown detail "%s" as given', (field) => {
    const problem = batchProblemResponse({ field })

    const { rows } = new ManifestProblemsViewModel([problem])

    expect(rows[0].detail).toBe(field)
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
