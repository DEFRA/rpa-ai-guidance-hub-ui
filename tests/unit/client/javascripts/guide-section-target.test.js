// @vitest-environment jsdom
import { addressedElement, namesHeading } from '../../../../src/client/javascripts/guide-section-target.js'

/** The guide as the server draws it, saying which heading `section` names. */
function drawGuide ({ format = 'stepper', addressed } = {}) {
  document.body.innerHTML = `
    <div data-guide-format="${format}"${addressed ? ` data-guide-addressed="${addressed}"` : ''}></div>
    <div data-guide-page="1" data-guide-page-section="assign-case">
      <h2 id="assign-case">Assign case</h2>
      <h3 id="help-1">Help</h3>
      <h4 id="late-payment">Late payment</h4>
    </div>`
}

describe('where an address goes', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  test.each(['stepper', 'traditional'])('is the heading its section names, in the %s format', (format) => {
    drawGuide({ format, addressed: 'late-payment' })

    expect(addressedElement({ hash: '' }, document)).toBe(document.getElementById('late-payment'))
  })

  test.each([
    ['the fragment\'s element', '#help-1', 'help-1'],
    ['the section\'s heading, for a fragment not on the page', '#gone', 'late-payment'],
    ['the section\'s heading, for a malformed fragment', '#%', 'late-payment']
  ])('goes to %s', (_, hash, id) => {
    drawGuide({ addressed: 'late-payment' })

    expect(addressedElement({ hash }, document)).toBe(document.getElementById(id))
  })

  test('is a page\'s own heading in the traditional view', () => {
    drawGuide({ format: 'traditional', addressed: 'assign-case' })

    expect(addressedElement({ hash: '' }, document)).toBe(document.getElementById('assign-case'))
  })

  test('is none for a page\'s own heading in the stepper', () => {
    drawGuide({ addressed: 'assign-case' })

    expect(addressedElement({ hash: '' }, document)).toBeNull()
    expect(namesHeading(document)).toBe(true)
  })

  test('is none when no heading is named', () => {
    drawGuide()

    expect(addressedElement({ hash: '' }, document)).toBeNull()
    expect(namesHeading(document)).toBe(false)
  })
})
