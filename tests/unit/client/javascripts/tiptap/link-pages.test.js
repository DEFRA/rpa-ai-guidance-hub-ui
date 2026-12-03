// @vitest-environment jsdom
import { Editor } from '@tiptap/core'

import { EXTENSIONS } from '../../../../../src/client/javascripts/tiptap/extensions.js'
import { linkPagesExtension } from '../../../../../src/client/javascripts/tiptap/link-pages.js'

const FORM = 'https://example.sharepoint.com/:w:/r/teams/Team1234/Claims/The%20Claim%20Form.docx?d=w1'
const FORM_PAGE = { href: FORM, text: 'the claim form', picture: null, page: '/guides/guide-1/links/version-1.1' }

function viewerOf (markdown, linkPages) {
  const element = document.createElement('div')
  const editor = new Editor({
    element,
    extensions: [...EXTENSIONS, linkPagesExtension(linkPages)],
    content: markdown,
    contentType: 'markdown',
    editable: false
  })

  return editor.view.dom
}

function iconsIn (dom) {
  return [...dom.querySelectorAll('a.app-link-page')]
}

describe('the icon beside a link in the viewer', () => {
  test('follows a link listed by its address and words, naming it, and goes to its page', () => {
    const dom = viewerOf(`Fill in [the claim form](${FORM}), then read [the rules](https://www.gov.uk/rules).`, [FORM_PAGE])

    const [icon, ...others] = iconsIn(dom)

    expect(others).toEqual([])
    expect(icon).toHaveAttribute('href', FORM_PAGE.page)
    expect(icon).toHaveTextContent('Where this link goes: the claim form')
    expect(icon.previousElementSibling).toHaveAttribute('href', FORM)
  })

  test('follows a link whose words have marks of their own once, after all its words', () => {
    const dom = viewerOf(`Fill in [the **claim** form](${FORM}).`, [FORM_PAGE])

    const icons = iconsIn(dom)

    expect(icons).toHaveLength(1)
    expect(icons[0].previousElementSibling).toHaveTextContent('form')
  })

  test.each([
    ['one break', String.raw`the claim\
form`],
    ['two breaks', String.raw`the claim\
\
form`]
  ])('follows a link broken over lines by %s once, reading each break as a space', (_breaks, words) => {
    const dom = viewerOf(`Fill in [${words}](${FORM}).`, [FORM_PAGE])

    const icons = iconsIn(dom)

    expect(icons).toHaveLength(1)
    expect(icons[0].previousElementSibling).toHaveTextContent('form')
  })

  test('follows each of two links to one folder on lines of their own, after its own words', () => {
    const folder = 'https://example.sharepoint.com/teams/Team1234/Claims/Forms/AllItems.aspx?id=%2Fteams%2FTeam1234%2FClaims%2FGeneral'
    const listed = text => ({ href: folder, text, picture: null, page: `/guides/guide-1/links/${text}` })
    const dom = viewerOf(`[Checks](${folder})  \n[Reductions](${folder})`, [listed('Checks'), listed('Reductions')])

    const icons = iconsIn(dom)

    expect(icons.map(icon => [icon.previousElementSibling.textContent, icon.getAttribute('href')])).toEqual([
      ['Checks (opens in new tab)', '/guides/guide-1/links/Checks'],
      ['Reductions (opens in new tab)', '/guides/guide-1/links/Reductions']
    ])
  })

  test('stands outside a link that follows its own at once', () => {
    const dom = viewerOf(`Fill in [the claim form](${FORM})[the rules](https://www.gov.uk/rules).`, [FORM_PAGE])

    const [icon] = iconsIn(dom)

    expect(icon.parentElement.closest('a')).toBeNull()
  })

  test('is not beside a link whose words are not those listed', () => {
    const dom = viewerOf(`Fill in [the old claim form](${FORM}).`, [FORM_PAGE])

    expect(iconsIn(dom)).toEqual([])
  })
})

describe('the viewer mounted on a guide\'s section', () => {
  test('draws the icons the page lists for it', async () => {
    const { mount } = await import('../../../../../src/client/javascripts/tiptap/viewer.js')
    const list = document.createElement('script')
    list.type = 'application/json'
    list.id = 'guide:link-pages'
    list.textContent = JSON.stringify([FORM_PAGE])
    const element = document.createElement('div')
    element.dataset.tiptapMarkdown = ''
    document.body.append(list)
    element.innerHTML = `<script type="application/json">${JSON.stringify(`Fill in [the claim form](${FORM}).`)}</script>`
    document.body.append(element)

    mount(element)

    expect(iconsIn(element).map(icon => icon.getAttribute('href'))).toEqual([FORM_PAGE.page])
  })
})
