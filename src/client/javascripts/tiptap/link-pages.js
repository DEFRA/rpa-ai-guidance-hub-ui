/**
 * @module The icon after each of a guide's links to a Word document or a
 * folder in the viewer, as the server-drawn guide has it: a decoration, as the
 * viewer owns its DOM and would undo an element added to it.
 */

import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

import { linkPageFinder, linkPageIconHtml } from '../../../constants/link-pages.js'

/**
 * @private
 * @param {import('@tiptap/pm/model').Node} doc
 * @returns {Array<{href: string, from: number, to: number, parts: Array<{from: number, to: number}>}>}
 *   Each link in the document, in order, as one run however many marks its
 *   words have, and across a line break, which the link's mark does not
 *   cover; its parts are its words between the breaks
 */
function _linkRuns (doc) {
  const runs = []

  doc.descendants((node, position) => {
    const mark = node.isText ? node.marks.find(each => each.type.name === 'link') : undefined
    const last = runs.at(-1)

    if (node.type.name === 'hardBreak' && (last?.to === position || last?.afterBreak === position)) {
      last.afterBreak = position + node.nodeSize
      return
    }

    if (!mark) {
      return
    }

    const to = position + node.nodeSize
    const goesOn = last?.mark.eq(mark)

    if (goesOn && last.to === position) {
      last.to = to
      last.parts.at(-1).to = to
    } else if (goesOn && last.afterBreak === position) {
      last.to = to
      last.parts.push({ from: position, to })
    } else {
      runs.push({ mark, href: mark.attrs.href, from: position, to, parts: [{ from: position, to }] })
    }
  })

  return runs
}

/**
 * @private
 * @param {import('@tiptap/pm/model').Node} doc
 * @param {{href: string, from: number, to: number, parts: Array<{from: number, to: number}>}} run
 * @param {ReturnType<typeof linkPageFinder>} linkPageOf
 * @returns {Array<{at: number, linkPage: import('../../../constants/link-pages.js').LinkPage}>}
 *   The listed link the run is, after its words; else each listed link a
 *   part of it is, as links to one address on lines of their own look like
 *   one link broken over those lines
 */
function _listed (doc, run, linkPageOf) {
  const whole = linkPageOf(run.href, doc.textBetween(run.from, run.to, '', ' '))

  if (whole) {
    return [{ at: run.to, linkPage: whole }]
  }

  return run.parts.flatMap((part) => {
    const linkPage = linkPageOf(run.href, doc.textBetween(part.from, part.to))

    return linkPage ? [{ at: part.to, linkPage }] : []
  })
}

/**
 * @private
 * @param {import('../../../constants/link-pages.js').LinkPage} linkPage
 * @returns {Element} The icon, built from the HTML the server draws too
 */
function _icon (linkPage) {
  const template = document.createElement('template')
  template.innerHTML = linkPageIconHtml(linkPage)

  return template.content.firstElementChild
}

/**
 * @private
 * @param {import('@tiptap/pm/model').Node} doc
 * @param {Array<import('../../../constants/link-pages.js').LinkPage>} linkPages
 * @returns {DecorationSet}
 */
function _decorations (doc, linkPages) {
  const linkPageOf = linkPageFinder(linkPages)

  return DecorationSet.create(doc, _linkRuns(doc).flatMap(run => _listed(doc, run, linkPageOf)).map(({ at, linkPage }) =>
    Decoration.widget(at, () => _icon(linkPage), { side: 1, marks: [], key: linkPage.page })
  ))
}

/**
 * @param {Array<import('../../../constants/link-pages.js').LinkPage>} linkPages
 *   - The links that have the icon to their page beside them
 * @returns {Extension} The viewer's icons beside those links
 */
function linkPagesExtension (linkPages) {
  const key = new PluginKey('linkPages')

  return Extension.create({
    name: 'linkPages',
    addProseMirrorPlugins () {
      return [new Plugin({
        key,
        state: {
          init: (_config, { doc }) => _decorations(doc, linkPages),
          apply: (transaction, decorations) => decorations.map(transaction.mapping, transaction.doc)
        },
        props: {
          decorations: state => key.getState(state)
        }
      })]
    }
  })
}

export {
  linkPagesExtension
}
