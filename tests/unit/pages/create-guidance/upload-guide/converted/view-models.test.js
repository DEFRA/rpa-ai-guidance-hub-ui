import { ConvertedViewModel } from '../../../../../../src/pages/create-guidance/upload-guide/converted/view-models.js'

describe('ConvertedViewModel', () => {
  test('gives the address of the guide, to view it', () => {
    const viewModel = new ConvertedViewModel({ guideTitle: 'Converted Guide', isNewVersion: false, guideId: 'document-1' })

    expect(viewModel.guideUrl).toBe('/guides/document-1')
  })

  test('gives no address to view when the guide\'s id is not known', () => {
    const viewModel = new ConvertedViewModel({ guideTitle: 'Converted Guide', isNewVersion: false, guideId: null })

    expect(viewModel.guideUrl).toBeNull()
  })

  test('says whether the guide is a new version, with its title and the page\'s', () => {
    const viewModel = new ConvertedViewModel({ guideTitle: 'Converted Guide', isNewVersion: true })

    expect(viewModel.guideTitle).toBe('Converted Guide')
    expect(viewModel.isNewVersion).toBe(true)
    expect(viewModel.pageTitle).toBe('Guidance converted')
  })
})
