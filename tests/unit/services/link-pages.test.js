import { linkPagesOf } from '../../../src/services/link-pages.js'

describe('linkPagesOf', () => {
  test('gives no link pages when there is neither a list nor a latest version', () => {
    expect(linkPagesOf(null, { id: 'guide-1', latestVersion: null }, href => href)).toEqual([])
  })
})
