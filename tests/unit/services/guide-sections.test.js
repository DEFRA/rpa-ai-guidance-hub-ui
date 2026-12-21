import { findHeading, resolveAnchors, resolveImages, splitIntoSections } from '../../../src/services/guide-sections.js'

describe('splitIntoSections', () => {
  test('splits at the shallowest heading and drops the title', () => {
    const markdown = [
      '# Guide title',
      '',
      '## 1 Overview',
      '',
      'Overview text.',
      '',
      '### 1.1 Detail',
      '',
      '- one',
      '- two',
      '',
      '## 2 Assign case',
      '',
      'Assign text.'
    ].join('\n')

    expect(splitIntoSections(markdown)).toEqual([
      {
        id: 'section-1',
        title: '1 Overview',
        slug: '1-overview',
        sectionAnchor: '1-overview',
        headingIds: ['1-1-detail'],
        headingTitles: ['1.1 Detail'],
        headingSectionAnchors: ['1-1-detail'],
        subheadings: [{ title: '1.1 Detail', slug: '1-1-detail' }],
        markdown: 'Overview text.\n\n### 1.1 Detail\n\n- one\n- two'
      },
      {
        id: 'section-2',
        title: '2 Assign case',
        slug: '2-assign-case',
        sectionAnchor: '2-assign-case',
        headingIds: [],
        headingTitles: [],
        headingSectionAnchors: [],
        subheadings: [],
        markdown: 'Assign text.'
      }
    ])
  })

  test('puts text before the first heading in an Introduction section', () => {
    const sections = splitIntoSections('Some preface.\n\n## First\n\nBody.')

    expect(sections.map(section => section.title)).toEqual(['Introduction', 'First'])
    expect(sections[0].markdown).toBe('Some preface.')
  })

  test('has no Introduction when nothing comes before the first heading', () => {
    const sections = splitIntoSections('# Title\n\n## First\n\nBody.')

    expect(sections.map(section => section.title)).toEqual(['First'])
  })

  test('keeps a section that has a heading but no text', () => {
    expect(splitIntoSections('## Empty\n\n## Next\n\nBody.')).toEqual([
      { id: 'section-1', title: 'Empty', slug: 'empty', sectionAnchor: 'empty', headingIds: [], headingTitles: [], headingSectionAnchors: [], subheadings: [], markdown: '' },
      { id: 'section-2', title: 'Next', slug: 'next', sectionAnchor: 'next', headingIds: [], headingTitles: [], headingSectionAnchors: [], subheadings: [], markdown: 'Body.' }
    ])
  })

  test('is one Introduction section when there are no headings', () => {
    expect(splitIntoSections('Just text.')).toEqual([
      { id: 'section-1', title: 'Introduction', slug: null, sectionAnchor: null, headingIds: [], headingTitles: [], headingSectionAnchors: [], subheadings: [], markdown: 'Just text.' }
    ])
  })

  test('keeps a title that is not alone as a section heading', () => {
    const sections = splitIntoSections('# One\n\ntext\n\n# Two\n\nmore')

    expect(sections.map(section => section.title)).toEqual(['One', 'Two'])
  })

  test('uses the shallowest level when the first heading is deeper', () => {
    const sections = splitIntoSections('### Deep\n\ntext\n\n## Shallow\n\nmore')

    expect(sections.map(section => section.title)).toEqual(['Introduction', 'Shallow'])
    expect(sections[0].markdown).toContain('### Deep')
  })

  test('titles a section with its heading text, without formatting', () => {
    const [section] = splitIntoSections('## Use **bold** and [a link](#x)\n\ntext')

    expect(section.title).toBe('Use bold and a link')
  })

  test('does not split on headings inside code fences', () => {
    const sections = splitIntoSections('## A\n\n```\n## not a heading\n```\n\n## B\n\ntext')

    expect(sections.map(section => section.title)).toEqual(['A', 'B'])
  })

  test.each([[''], [null], [undefined], ['   \n\n']])('has no sections for %j', (markdown) => {
    expect(splitIntoSections(markdown)).toEqual([])
  })

  describe('subheadings', () => {
    test('are the headings one level below the section, not deeper ones', () => {
      const [section] = splitIntoSections('## 3 Work\n\n### 3.1 First\n\ntext\n\n#### 3.1.1 Deeper\n\n### 3.2 **Second**')

      expect(section.subheadings).toEqual([
        { title: '3.1 First', slug: '3-1-first' },
        { title: '3.2 Second', slug: '3-2-second' }
      ])
      expect(section.headingIds).toHaveLength(3)
    })
  })

  describe('anchors', () => {
    test('are the heading text lower-cased, without punctuation, spaces as hyphens', () => {
      const [section] = splitIntoSections(
        '## 3.3 Land is above (inside/within) or below (outside) the line.\n\n### Under_score & Ünïcode'
      )

      expect(section.slug).toBe('3-3-land-is-above-insidewithin-or-below-outside-the-line')
      expect(section.headingIds).toEqual(['under_score--ünïcode'])
    })

    test('turn a dot between two digits into a hyphen, and drop any other', () => {
      const [section] = splitIntoSections('## 1.2.3 Steps, e.g. these\n\n### 2024-25 Claims')

      expect(section.slug).toBe('1-2-3-steps-eg-these')
      expect(section.headingIds).toEqual(['2024-25-claims'])
    })

    test('number a repeated heading, counting the title that is dropped', () => {
      const sections = splitIntoSections('# Same\n\n## Same\n\ntext\n\n## Same\n\nmore\n\n### Same')

      expect(sections.map(section => section.slug)).toEqual(['same-1', 'same-2'])
      expect(sections[1].headingIds).toEqual(['same-3'])
    })

    test('have no slug for an Introduction made of text before the first heading', () => {
      const [intro] = splitIntoSections('Preface.\n\n## A')

      expect(intro.slug).toBeNull()
    })

    test('include headings inside quotes and lists, in order, without splitting on them', () => {
      const sections = splitIntoSections('## Section\n\n> ## Note\n\n- ### In a list\n\n### Details')

      expect(sections).toHaveLength(1)
      expect(sections[0].headingIds).toEqual(['note', 'in-a-list', 'details'])
      expect(sections[0].subheadings).toEqual([{ title: 'Details', slug: 'details' }])
    })

    test('include headings inside quotes when there are no section headings', () => {
      const [intro] = splitIntoSections('Preface.\n\n> ### Note')

      expect(intro.headingIds).toEqual(['note'])
    })
  })

  describe('headings that can be pinned and bookmarked', () => {
    test('are those the hub gives a section ID: on a line of their own beginning ##, not in a quote or a list, nor underlined', () => {
      const sections = splitIntoSections([
        '## 1 Intro', '', '### 1.1 Own', '', '> ### Quoted', '', '- ### Listed', '', 'Underlined', '----------', '', 'Text.'
      ].join('\n'))

      expect(sections.map(section => section.slug)).toEqual(['1-intro', 'underlined'])
      expect(sections[0].headingIds).toEqual(['1-1-own', 'quoted', 'listed'])
      expect(sections.map(section => [section.sectionAnchor, section.headingSectionAnchors])).toEqual([
        ['1-intro', ['1-1-own', null, null]],
        [null, []]
      ])
    })

    test('are known to the hub by anchors that number a repeat among them alone, not counting the title, nor headings in quotes or lists', () => {
      const sections = splitIntoSections('# Help\n\n## Help\n\n> ### Help\n\n- ### Help\n\n## Help\n\n### Help')

      expect(sections.map(section => [section.slug, section.sectionAnchor])).toEqual([['help-1', 'help'], ['help-4', 'help-1']])
      expect(sections.map(section => [section.headingIds, section.headingSectionAnchors])).toEqual([
        [['help-2', 'help-3'], [null, null]],
        [['help-5'], ['help-2']]
      ])
    })
  })
})

describe('resolveAnchors', () => {
  const sections = splitIntoSections([
    '## 1 One',
    '',
    'Go to [2 Two](#2-two), [2.1 Deep](#2-1-deep), [1 One](#1-one) or [elsewhere](#nowhere).',
    '',
    '## 2 Two',
    '',
    '### 2.1 Deep',
    '',
    'Back to [1 One](#1-one). Also [a site](https://example.com/#2-two) and [an image](a.png).'
  ].join('\n'))

  const resolved = resolveAnchors(sections, page => `/guides/g?page=${page}`)

  test('point a link at the page with the heading', () => {
    expect(resolved[0].markdown).toContain('[2 Two](/guides/g?page=2#2-two)')
    expect(resolved[0].markdown).toContain('[2.1 Deep](/guides/g?page=2#2-1-deep)')
    expect(resolved[1].markdown).toContain('[1 One](/guides/g?page=1#1-one)')
  })

  test('leave a link to a heading on the same page', () => {
    expect(resolved[0].markdown).toContain('[1 One](#1-one)')
  })

  test('leave a link to anything that is not a heading of the guide', () => {
    expect(resolved[0].markdown).toContain('[elsewhere](#nowhere)')
    expect(resolved[1].markdown).toContain('[a site](https://example.com/#2-two)')
    expect(resolved[1].markdown).toContain('[an image](a.png)')
  })

  test('do not change the sections it is given', () => {
    expect(sections[0].markdown).toContain('[2 Two](#2-two)')
  })

  describe('leave text that is not a link as it is', () => {
    const literal = [
      '## 1 One',
      '',
      'Inline `[Two](#2-two)` code and an escaped \\[Two\\](#2-two) example.',
      '',
      '![Two](#2-two) is an image.',
      '',
      '```md',
      '[Two](#2-two)',
      '```',
      '',
      '- a real [Two](#2-two) link in a list',
      '',
      '## 2 Two'
    ].join('\n')
    const [one] = resolveAnchors(splitIntoSections(literal), page => `/g?page=${page}`)

    test('code, escaped syntax and images', () => {
      expect(one.markdown).toContain('`[Two](#2-two)`')
      expect(one.markdown).toContain('\\[Two\\](#2-two)')
      expect(one.markdown).toContain('![Two](#2-two)')
      expect(one.markdown).toContain('```md\n[Two](#2-two)\n```')
    })

    test('still resolves a real link beside them', () => {
      expect(one.markdown).toContain('- a real [Two](/g?page=2#2-two) link in a list')
    })
  })
})

describe('resolveImages', () => {
  const [section] = splitIntoSections([
    '## One',
    '',
    '![A chart](../assets/chart.png) and ![](../assets/blank.png "Blank")',
    '',
    '[![Linked](../assets/linked.png)](#one) and [a link](../assets/not-an-image.png)',
    '',
    '`![Code](../assets/code.png)` and ![Elsewhere](https://example.com/x.png)',
    '',
    '1. A step',
    '   ![Step](../assets/step.png)',
    '   - A sub-step',
    '     ![Sub-step](../assets/sub-step.png)',
    '',
    '> A quote',
    '> ![Quoted](../assets/quoted.png)'
  ].join('\n'))

  const [resolved] = resolveImages([section], href => href.startsWith('../assets/')
    ? `/guides/g/assets/${href.slice('../assets/'.length)}`
    : href)

  test('point an image at the address it is served from', () => {
    expect(resolved.markdown).toContain('![A chart](/guides/g/assets/chart.png)')
    expect(resolved.markdown).toContain('![](/guides/g/assets/blank.png "Blank")')
  })

  test('point an image inside a link at it too', () => {
    expect(resolved.markdown).toContain('[![Linked](/guides/g/assets/linked.png)](#one)')
  })

  test('point images in lists and quotes at it', () => {
    expect(resolved.markdown).toContain([
      '1. A step',
      '   ![Step](/guides/g/assets/step.png)',
      '   - A sub-step',
      '     ![Sub-step](/guides/g/assets/sub-step.png)',
      '',
      '> A quote',
      '> ![Quoted](/guides/g/assets/quoted.png)'
    ].join('\n'))
  })

  test('leave links, code and images it does not change as they are', () => {
    expect(resolved.markdown).toContain('[a link](../assets/not-an-image.png)')
    expect(resolved.markdown).toContain('`![Code](../assets/code.png)`')
    expect(resolved.markdown).toContain('![Elsewhere](https://example.com/x.png)')
  })

  test('do not change the sections it is given', () => {
    expect(section.markdown).toContain('![A chart](../assets/chart.png)')
  })

  describe('leave code beside a quoted image as it is', () => {
    const toServed = href => href.replace('../assets/', '/guides/g/assets/')

    test('inline code', () => {
      const [quoted] = resolveImages([{ markdown: '> `first\n> ![X](../assets/x.png)` ![X](../assets/x.png)' }], toServed)

      expect(quoted.markdown).toBe('> `first\n> ![X](../assets/x.png)` ![X](/guides/g/assets/x.png)')
    })

    test('fenced code in the quote', () => {
      const markdown = '> ```\n> ![X](../assets/x.png)\n> ```\n> `a\n> b` ![X](../assets/x.png)'

      const [quoted] = resolveImages([{ markdown }], toServed)

      expect(quoted.markdown).toBe('> ```\n> ![X](../assets/x.png)\n> ```\n> `a\n> b` ![X](/guides/g/assets/x.png)')
    })

    test('fenced code after the quote', () => {
      const markdown = '> `a\n> b` ![X](../assets/x.png)\n\n```\n![X](../assets/x.png)\n```'

      const [quoted] = resolveImages([{ markdown }], toServed)

      expect(quoted.markdown).toBe('> `a\n> b` ![X](/guides/g/assets/x.png)\n\n```\n![X](../assets/x.png)\n```')
    })
  })

  describe('leave indented code after a blank line as it is', () => {
    const toServed = href => href.replace('../assets/', '/guides/g/assets/')

    test('after a paragraph', () => {
      const [resolved] = resolveImages([{ markdown: 'Intro\n\n    ![X](../assets/x.png)\n![X](../assets/x.png)' }], toServed)

      expect(resolved.markdown).toBe('Intro\n\n    ![X](../assets/x.png)\n![X](/guides/g/assets/x.png)')
    })

    test('fenced after a quote', () => {
      const markdown = '> Quote\n\n   ```\n   ![X](../assets/x.png)\n   ```\n![X](../assets/x.png)'

      const [resolved] = resolveImages([{ markdown }], toServed)

      expect(resolved.markdown).toBe('> Quote\n\n   ```\n   ![X](../assets/x.png)\n   ```\n![X](/guides/g/assets/x.png)')
    })
  })
})

describe('findHeading', () => {
  const sections = splitIntoSections([
    '# Guide',
    '',
    '## 1 Introduction',
    '',
    '### 1.1 Before you *begin*',
    '',
    '## 2 Assign case',
    '',
    'Assign it.'
  ].join('\n'))

  test.each([
    ['a section\'s own heading', '2-assign-case', { anchor: '2-assign-case', slug: '2-assign-case', title: '2 Assign case', page: 2 }],
    ['a heading inside a section, as plain text', '1-1-before-you-begin', { anchor: '1-1-before-you-begin', slug: '1-1-before-you-begin', title: '1.1 Before you begin', page: 1 }]
  ])('finds %s, with its page', (_case, anchor, found) => {
    expect(findHeading(sections, anchor)).toEqual(found)
  })

  test.each([
    ['first', 'help', { anchor: 'help', slug: 'help-1', title: 'Help', page: 1 }],
    ['second', 'help-1', { anchor: 'help-1', slug: 'help-2', title: 'Help', page: 2 }]
  ])('finds the %s of two sections that repeat the title by the hub\'s anchor, with its anchor on the page', (_which, anchor, found) => {
    const repeated = splitIntoSections('# Help\n\n## Help\n\nFirst.\n\n## Help\n\nSecond.')

    expect(findHeading(repeated, anchor)).toEqual(found)
  })

  test.each([
    ['an anchor the guide has not', '9-never'],
    ['a heading the hub gives no section ID', 'quoted']
  ])('finds nothing at %s', (_case, anchor) => {
    expect(findHeading(splitIntoSections('## Section\n\n> ### Quoted'), anchor)).toBeNull()
  })
})
