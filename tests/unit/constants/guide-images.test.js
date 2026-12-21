import { imagePlaceholderHtml, isUnservedImage } from '../../../src/constants/guide-images.js'

describe('isUnservedImage', () => {
  test.each([
    '/guides/g/assets/a.emf',
    '/guides/g/assets/a.WMF',
    '/guides/g/assets/a'
  ])('is true for %s', (href) => {
    expect(isUnservedImage(href)).toBe(true)
  })

  test.each([
    '/guides/g/assets/a.png',
    '/guides/g/assets/a.JPG',
    '/guides/g/assets/a.jpeg',
    '/guides/g/assets/a.webp',
    'https://www.gov.uk/a.emf',
    '/images/a.emf'
  ])('is false for %s', (href) => {
    expect(isUnservedImage(href)).toBe(false)
  })
})

describe('imagePlaceholderHtml', () => {
  test('says the picture cannot be shown', () => {
    expect(imagePlaceholderHtml('')).toBe(
      '<span class="app-guide-image-error">' +
      '<span class="app-guide-image-error__line">This picture cannot be shown.</span> ' +
      '<span class="app-guide-image-error__line">Refresh the page to try again. If it still does not show, contact the AI Capability and Enablement team.</span>' +
      '</span>'
    )
  })

  test('names the picture by its escaped alt text', () => {
    expect(imagePlaceholderHtml('<b>"Save"</b>')).toContain(
      '<span class="app-guide-image-error__line">The picture of ‘&lt;b&gt;&quot;Save&quot;&lt;/b&gt;’ cannot be shown.</span>'
    )
  })

  test('treats blank alt text as none', () => {
    expect(imagePlaceholderHtml('  ')).toContain('This picture cannot be shown.')
  })

  test('shortens long alt text', () => {
    const html = imagePlaceholderHtml(`${'a'.repeat(98)} bcd`)

    expect(html).toContain(`The picture of ‘${'a'.repeat(98)}…’ cannot be shown.`)
  })
})
