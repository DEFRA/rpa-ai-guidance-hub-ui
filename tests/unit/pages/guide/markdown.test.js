import { within } from '@testing-library/dom'
import { JSDOM } from 'jsdom'

import { renderMarkdownFallback } from '../../../../src/pages/guide/markdown.js'

/**
 * @param {string} markdown
 * @returns {ReturnType<typeof within>} The fallback's queries, to find what it
 *   draws as a reader finds it
 */
function fallbackOf (markdown) {
  const { document } = new JSDOM(`<body>${renderMarkdownFallback(markdown)}</body>`).window

  return within(document.body)
}

/**
 * @param {string} markdown
 * @returns {Array<[string, string]>} Each heading the Markdown is drawn with,
 *   in order: its element's name and its words
 */
function headingsOf (markdown) {
  return fallbackOf(markdown).getAllByRole('heading').map((heading) => [heading.tagName, heading.textContent])
}

/**
 * @param {string} cell - A table cell, as the Markdown writes it
 * @returns {HTMLTableCellElement} The cell as it is drawn, in a table with
 *   one header and one row
 */
function cellOf (cell) {
  return fallbackOf(`| Step |\n| --- |\n| ${cell} |`).getByRole('cell')
}

describe('renderMarkdownFallback', () => {
  test('renders headings, lists and emphasis', () => {
    const html = renderMarkdownFallback('### Heading\n\n- one\n- **two**')

    expect(html).toContain('<h3>Heading</h3>')
    expect(html).toContain('<li>one</li>')
    expect(html).toContain('<strong>two</strong>')
  })

  test('escapes raw HTML rather than passing it through', () => {
    const html = renderMarkdownFallback('<script>alert(1)</script>\n\n<u onclick="x">no</u>')

    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<u onclick')
    expect(html).toContain('&lt;script&gt;')
  })

  test('keeps bare formatting tags', () => {
    const html = renderMarkdownFallback('Use <u>only</u> with <b>this</b><br>and <br/>that')

    expect(html).toContain('<u>only</u>')
    expect(html).toContain('<b>this</b><br>and <br/>that')
  })

  test('keeps superscript and subscript, which the guides write as tags', () => {
    const html = renderMarkdownFallback('12 m<sup>2</sup> of H<sub>2</sub>O')

    expect(html).toContain('12 m<sup>2</sup> of H<sub>2</sub>O')
  })

  test.each([
    ['javascript:alert(1)'],
    ['data:text/html;base64,AAAA'],
    ['//evil.example']
  ])('drops the unsafe link address %s but keeps its text', (href) => {
    const html = renderMarkdownFallback(`[click me](${href})`)

    expect(html).toContain('click me')
    expect(html).not.toContain('<a')
    expect(html).not.toContain(href)
  })

  test.each([
    ['https://example.com/page'],
    ['mailto:someone@example.com'],
    ['#11-eligibility'],
    ['/guides/guide-1']
  ])('keeps the safe link address %s', (href) => {
    expect(renderMarkdownFallback(`[go](${href})`)).toContain(`<a href="${href}"`)
  })

  test('opens a link to another site in a new tab, saying so to a screen reader', () => {
    const link = fallbackOf('See [GOV.UK](https://www.gov.uk/x).').getByRole('link', { name: /^GOV\.UK ?\(opens in new tab\)$/ })

    expect(link).toHaveAttribute('href', 'https://www.gov.uk/x')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  test.each([
    ['a place in the same guide', '#eligibility'],
    ['another guide in the hub', '/guides/guide-2/claim-form'],
    ['an email address', 'mailto:someone@example.com']
  ])('leaves a link to %s in the same tab', (_, href) => {
    const link = fallbackOf(`[go](${href})`).getByRole('link', { name: 'go' })

    expect(link).toHaveAttribute('href', href)
    expect(link).not.toHaveAttribute('target')
  })

  test('keeps an image from the guide and drops an unsafe one', () => {
    const safe = renderMarkdownFallback('![alt](/guides/guide-1/assets/abc.png)')
    const unsafe = renderMarkdownFallback('![alt](javascript:alert(1))')

    expect(safe).toContain('<img src="/guides/guide-1/assets/abc.png" alt="alt" loading="lazy">')
    expect(unsafe).not.toContain('<img')
    expect(unsafe).not.toContain('javascript')
  })

  test('escapes quotes in a title and alt text', () => {
    const html = renderMarkdownFallback('[go](/x "a \\"quoted\\" title")\n\n![a"b](/y.png)')

    expect(html).not.toMatch(/title="[^"]*"[^ >]*"/)
    expect(html).toContain('alt="a&quot;b"')
  })

  test('gives the headings the ids it is given, in order, escaped', () => {
    const html = renderMarkdownFallback('### One\n\ntext\n\n#### Two\n\n### Three', { headingIds: ['one', 'a"b'] })

    expect(html).toContain('<h3 id="one">One</h3>')
    expect(html).toContain('<h4 id="a&quot;b">Two</h4>')
    expect(html).toContain('<h3>Three</h3>')
  })

  describe('heading levels', () => {
    test.each([['#'], ['##'], ['###'], ['#####']])('draws a first heading written as %s as an h3, under the section\'s h2', (marker) => {
      expect(headingsOf(`${marker} First`)).toEqual([['H3', 'First']])
    })

    test('draws a heading at most a level below the one before, so no level is skipped', () => {
      expect(headingsOf('### One\n\n##### Two\n\n###### Three')).toEqual([['H3', 'One'], ['H4', 'Two'], ['H5', 'Three']])
    })

    test('draws headings written at the same depth under one heading at the same level', () => {
      expect(headingsOf('## One\n\n##### Two\n\n##### Three')).toEqual([['H3', 'One'], ['H4', 'Two'], ['H4', 'Three']])
    })

    test('comes back up to the level of the heading it is written level with', () => {
      expect(headingsOf('## One\n\n### Two\n\n#### Three\n\n### Four\n\n## Five'))
        .toEqual([['H3', 'One'], ['H4', 'Two'], ['H5', 'Three'], ['H4', 'Four'], ['H3', 'Five']])
    })

    test('draws nothing below an h6', () => {
      expect(headingsOf('# One\n\n## Two\n\n### Three\n\n#### Four\n\n##### Five\n\n###### Six').map(([tag]) => tag))
        .toEqual(['H3', 'H4', 'H5', 'H6', 'H6', 'H6'])
    })

    test('draws a heading in a quote by the same rule', () => {
      expect(headingsOf('### One\n\n> # Note\n>\n> ##### Detail')).toEqual([['H3', 'One'], ['H3', 'Note'], ['H4', 'Detail']])
    })
  })

  describe('tables', () => {
    const TABLE = '| Code | Meaning |\n| --- | :-: |\n| H1 | On hold |'

    test('marks the header row\'s cells as their columns\' headers, in the table\'s head', () => {
      const headers = fallbackOf(TABLE).getAllByRole('columnheader')

      expect(headers.map((header) => [header.textContent, header.getAttribute('scope'), header.closest('thead') !== null]))
        .toEqual([['Code', 'col', true], ['Meaning', 'col', true]])
    })

    test('leaves the other rows\' cells as plain cells, in the table\'s body', () => {
      const cells = fallbackOf(TABLE).getAllByRole('cell')

      expect(cells.map((cell) => [cell.textContent, cell.hasAttribute('scope'), cell.closest('tbody') !== null]))
        .toEqual([['H1', false, true], ['On hold', false, true]])
    })

    test('keeps a column\'s alignment on its header and its cells', () => {
      const table = fallbackOf(TABLE)

      expect(table.getByRole('columnheader', { name: 'Meaning' })).toHaveAttribute('align', 'center')
      expect(table.getByRole('cell', { name: 'On hold' })).toHaveAttribute('align', 'center')
      expect(table.getByRole('columnheader', { name: 'Code' })).not.toHaveAttribute('align')
    })

    test('draws the table alone in a wrapper of its own', () => {
      const table = fallbackOf(TABLE).getByRole('table')

      expect(table.parentElement).toHaveClass('app-guide-table')
      expect(table.parentElement.children).toHaveLength(1)
    })

    test('draws a cell whose lines are all list items as that list', () => {
      const cell = cellOf('- the area<br>- the **rate**')

      expect(within(cell).getAllByRole('listitem').map((item) => item.innerHTML)).toEqual(['the area', 'the <strong>rate</strong>'])
      expect(cell).not.toHaveTextContent('- ')
      expect(cell.querySelector('br')).toBeNull()
    })

    test('keeps the lines before a cell\'s list above it, in a paragraph', () => {
      const cell = cellOf('Check:<br>both of<br>- the area<br>- the rate')

      expect(cell.innerHTML).toBe('<p>Check:<br>both of</p><ul><li>the area</li><li>the rate</li></ul>')
    })

    test.each([
      ['a line after its first item is not an item', '- one<br>two'],
      ['it has lines but no item', 'one<br>two'],
      ['its dash is not at the start of a line', 'one - two']
    ])('leaves a cell as it is written where %s', (_case, written) => {
      const cell = cellOf(written)

      expect(cell.innerHTML).toBe(written)
    })

    test('escapes raw HTML in a cell\'s list as it does anywhere else', () => {
      const cell = cellOf('- <script>alert(1)</script><br>- two')

      expect(cell.querySelector('script')).toBeNull()
      expect(within(cell).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['<script>alert(1)</script>', 'two'])
    })
  })

  describe('coloured spans', () => {
    test.each([['red'], ['blue']])('colours text marked .%s, by class', (colour) => {
      const html = renderMarkdownFallback(`Complete the parts in [${colour}]{.${colour}}.`)

      expect(html).toContain(`<span class="markdown-preview__text--${colour}">${colour}</span>`)
      expect(html).not.toContain('{.')
      expect(html).not.toContain('style=')
    })

    test('keeps formatting and escapes raw HTML inside the span', () => {
      const html = renderMarkdownFallback('[**bold** <s>raw</s> &lt;input name&gt;]{.red}')

      expect(html).toContain('<span class="markdown-preview__text--red"><strong>bold</strong> &lt;s&gt;raw&lt;/s&gt; &lt;input name&gt;</span>')
    })

    test('works inside a quote and a list', () => {
      const html = renderMarkdownFallback('> Version used:[&lt;version&gt;]{.red}\n\n- fill in [this]{.blue}')

      expect(html).toContain('<blockquote>')
      expect(html).toContain('markdown-preview__text--red')
      expect(html).toContain('<li>fill in <span class="markdown-preview__text--blue">this</span></li>')
    })

    test('leaves a colour that is not in the palette as the text it is', () => {
      const html = renderMarkdownFallback('[pink]{.pink}')

      expect(html).not.toContain('<span')
      expect(html).toContain('[pink]{.pink}')
    })

    test('does not take a link for a coloured span', () => {
      const html = renderMarkdownFallback('[a link](/x) and [text]{.red}')

      expect(html).toContain('<a href="/x">a link</a>')
      expect(html).toContain('<span class="markdown-preview__text--red">text</span>')
    })

    test('cannot be given a class by the guide', () => {
      const html = renderMarkdownFallback('[x]{.red" onmouseover="alert(1)}')

      expect(html).not.toContain('onmouseover="')
    })
  })

  test.each([[''], [null], [undefined]])('renders %j as nothing', (markdown) => {
    expect(renderMarkdownFallback(markdown)).toBe('')
  })
})
