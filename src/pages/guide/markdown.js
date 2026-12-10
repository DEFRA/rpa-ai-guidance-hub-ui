import { Marked, Renderer, TextRenderer } from 'marked'

import { bookmarkedToHtml, headingControlsHtml } from '../../constants/heading-bookmarks.js'
import { linkPageFinder, linkPageIconHtml } from '../../constants/link-pages.js'
import { NEW_TAB_TEXT, opensInNewTab } from '../../constants/new-tab-links.js'
// The palette is shared with the guide editor's extensions
// (tiptap/coloured-text.js), which write the same spans.
import { COLOURED_SPAN, colourClass } from '../../constants/text-colours.js'
import { relativeHref } from '../common/relative-href.js'

const SAFE_ABSOLUTE_LINK = /^(https?:|mailto:)/i

// The bare inline formatting tags the guides' source documents use. Only these
// exact tags, with no attributes, are passed through.
const FORMATTING_TAG = /(<\/?(?:u|b|strong|em|i|br|sup|sub)\s*\/?>)/gi

// A section's own heading is the page's h2, so the headings inside it start
// a level below.
const TOP_HEADING_LEVEL = 3
const DEEPEST_HEADING_LEVEL = 6

// How a list's item begins in a table's cell, whose row is one line of
// Markdown: the guide's lists there are written `- one<br>- two`.
const CELL_ITEM_MARKER = '- '
const CELL_LINE_BREAK = /^<br\s*\/?>$/i

// The entities the guides' Markdown writes for characters in words, as a
// reader of the words (the API) has them.
const ENTITIES = new Map([['&amp;', '&'], ['&lt;', '<'], ['&gt;', '>'], ['&quot;', '"'], ['&#39;', "'"]])

const ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}

/**
 * @private
 * @param {string} text
 * @returns {string}
 */
function _escape (text) {
  return String(text).replaceAll(/[&<>"']/g, character => ESCAPES[character])
}

/**
 * @private
 * @param {string} text - Words as the Markdown writes them
 * @returns {string} The words, their entities read as the characters they are
 */
function _decoded (text) {
  return text.replaceAll(/&(?:amp|lt|gt|quot|#39);/g, entity => ENTITIES.get(entity))
}

/**
 * A link's words as the API reads them: a `<br>` is a space between them, and
 * a picture shows none, whatever its alt text.
 */
class LinkWordsRenderer extends TextRenderer {
  html ({ text }) {
    return text.toLowerCase().startsWith('<br') ? ' ' : text
  }

  image () {
    return ''
  }
}

/**
 * @private
 * @param {import('marked').Parser} parser
 * @param {import('marked').Token[]} tokens - The link's own tokens
 * @returns {string} The link's words, as the API reads them
 */
function _linkWords (parser, tokens) {
  const renderer = new LinkWordsRenderer()
  renderer.parser = parser

  return _decoded(parser.parseInline(tokens, renderer))
}

/**
 * Escapes HTML, but keeps the bare formatting tags (`<u>`, `<b>`, `<br>` and
 * the like) as the tags they are.
 *
 * @private
 * @param {string} html
 * @returns {string}
 */
function _escapeKeepingFormatting (html) {
  return String(html)
    .split(FORMATTING_TAG)
    .map((part, index) => index % 2 === 1 ? part.replaceAll(/\s+/g, '').toLowerCase() : _escape(part))
    .join('')
}

/**
 * A link or image address the page may emit: same-origin paths, in-page
 * anchors, and http(s) or mailto addresses. Anything else - `javascript:`,
 * `data:` and the like - is dropped.
 *
 * @private
 * @param {string} href
 * @returns {string|null}
 */
function _safeHref (href) {
  if (href.startsWith('#') || SAFE_ABSOLUTE_LINK.test(href)) {
    return href
  }

  return relativeHref(href, null)
}

/**
 * The renderers that keep guide Markdown, which comes from an uploaded
 * document and so is untrusted, from putting anything unsafe in the page:
 * raw HTML is escaped rather than passed through, and unsafe link and image
 * addresses are dropped. A link out of the hub opens in a new tab, saying so.
 * A table has its header row's cells marked as its columns' headers, and a
 * wrapper of its own to scroll sideways in when it is wider than the page.
 */
const SAFE_RENDERER = {
  html ({ text }) {
    return _escapeKeepingFormatting(text)
  },
  link ({ href, title, tokens }) {
    const text = this.parser.parseInline(tokens)
    const safe = _safeHref(href)

    if (safe === null) {
      return text
    }

    const titleAttribute = title ? ` title="${_escape(title)}"` : ''

    if (!opensInNewTab(safe)) {
      return `<a href="${_escape(safe)}"${titleAttribute}>${text}</a>`
    }

    return `<a href="${_escape(safe)}"${titleAttribute} target="_blank" rel="noopener noreferrer">${text}<span class="govuk-visually-hidden">${NEW_TAB_TEXT}</span></a>`
  },
  image ({ href, title, text }) {
    const safe = _safeHref(href)

    if (safe === null) {
      return _escape(text)
    }

    const titleAttribute = title ? ` title="${_escape(title)}"` : ''

    return `<img src="${_escape(safe)}" alt="${_escape(text)}"${titleAttribute} loading="lazy">`
  },
  table (token) {
    return `<div class="app-guide-table">${Renderer.prototype.table.call(this, token)}</div>\n`
  },
  tablecell ({ tokens, header, align }) {
    const content = _cellHtml(this.parser, tokens)
    const alignAttribute = align ? ` align="${align}"` : ''

    return header
      ? `<th scope="col"${alignAttribute}>${content}</th>\n`
      : `<td${alignAttribute}>${content}</td>\n`
  }
}

/**
 * @private
 * @param {import('marked').Token[]} tokens - A table cell's
 * @returns {Array<import('marked').Token[]>} The cell's lines: its tokens
 *   between its `<br>`s
 */
function _cellLines (tokens) {
  const lines = [[]]

  for (const token of tokens) {
    if (token.type === 'html' && CELL_LINE_BREAK.test(token.raw.trim())) {
      lines.push([])
    } else {
      lines.at(-1).push(token)
    }
  }

  return lines
}

/**
 * @private
 * @param {import('marked').Token[]} line - One line of a table cell
 * @returns {boolean} Whether the line is a list's item
 */
function _isCellItem ([first]) {
  return first?.type === 'text' && first.text.startsWith(CELL_ITEM_MARKER)
}

/**
 * @private
 * @param {import('marked').Parser} parser
 * @param {import('marked').Token[]} line - A list's item in a table cell
 * @returns {string} The item, without its marker
 */
function _cellItemHtml (parser, [first, ...rest]) {
  const words = { ...first, raw: first.raw.slice(CELL_ITEM_MARKER.length), text: first.text.slice(CELL_ITEM_MARKER.length) }

  return `<li>${parser.parseInline([words, ...rest])}</li>`
}

/**
 * A table cell's content. A cell whose lines, from the first list item on,
 * are all list items has them as the list they are, after any lines before
 * them; any other cell is left as it is written.
 *
 * @private
 * @param {import('marked').Parser} parser
 * @param {import('marked').Token[]} tokens - The cell's
 * @returns {string}
 */
function _cellHtml (parser, tokens) {
  const lines = _cellLines(tokens)
  const first = lines.findIndex(_isCellItem)

  if (first === -1 || !lines.slice(first).every(_isCellItem)) {
    return parser.parseInline(tokens)
  }

  const lead = lines.slice(0, first).map((line) => parser.parseInline(line)).join('<br>')
  const paragraph = lead ? `<p>${lead}</p>` : ''
  const items = lines.slice(first).map((line) => _cellItemHtml(parser, line)).join('')

  return `${paragraph}<ul>${items}</ul>`
}

/**
 * The level a section's next heading is drawn at, whatever level the guide's
 * document gave it: the first is an h3, under the section's own h2, and each
 * one after is at most a level below the one before, so no level is skipped.
 * Headings at the same depth under the same heading share a level.
 *
 * @private
 * @param {number[]} above - The depths, in the Markdown, of the headings the
 *   one before is under, and its own; kept up to date for the next call
 * @param {number} depth - The heading's depth in the Markdown
 * @returns {number} From 3 to 6
 */
function _headingLevel (above, depth) {
  while (above.length > 0 && above.at(-1) >= depth) {
    above.pop()
  }
  above.push(depth)

  return Math.min(TOP_HEADING_LEVEL + above.length - 1, DEEPEST_HEADING_LEVEL)
}

/**
 * A bracketed coloured span, `[text]{.red}`, which the guides use to mark the
 * parts of a note to fill in. Only the colours in the palette are coloured, by
 * class, because the page's CSP does not allow inline styles; any other
 * modifier is left as the text it is.
 */
const COLOURED_SPAN_EXTENSION = {
  name: 'colouredSpan',
  level: 'inline',
  start: source => source.indexOf('['),
  tokenizer (source) {
    const match = COLOURED_SPAN.exec(source)
    const [raw, text, modifier] = match ?? []

    if (!colourClass(modifier)) {
      return undefined
    }

    return { type: 'colouredSpan', raw, modifier, tokens: this.lexer.inlineTokens(text) }
  },
  renderer (token) {
    return `<span class="${colourClass(token.modifier)}">${this.parser.parseInline(token.tokens)}</span>`
  }
}

/**
 * Renders a section of a guide's Markdown to the HTML the guide page shows.
 * Its headings start at h3 and skip no level, its tables have their header
 * rows marked as headers and scroll sideways on their own.
 *
 * @param {string} markdown
 * @param {object} [options]
 * @param {string[]} [options.headingIds] - The ids to give the headings, in
 *   order, so the guide's links to them work
 * @param {Array<import('../../constants/heading-bookmarks.js').HeadingBookmark>} [options.headingBookmarks]
 *   - Each heading's controls, in order; a heading without them has none
 * @param {Array<import('../../constants/link-pages.js').LinkPage>} [options.linkPages]
 *   - The links that have the icon to their page beside them
 * @param {{ name: string, value: string }} [options.csrf] - The token the pin
 *   forms send
 * @returns {string} HTML that is safe to output unescaped
 */
function renderMarkdownFallback (markdown, options = {}) {
  const headingIds = options.headingIds ?? []
  const headingBookmarks = options.headingBookmarks ?? []
  const csrf = options.csrf
  const linkPageOf = linkPageFinder(options.linkPages ?? [])
  const headingsAbove = []
  let headings = 0

  const renderer = new Marked({
    extensions: [COLOURED_SPAN_EXTENSION],
    renderer: {
      ...SAFE_RENDERER,
      link (token) {
        const html = SAFE_RENDERER.link.call(this, token)
        const words = _linkWords(this.parser, token.tokens)
        const picture = token.tokens.find(each => each.type === 'image')?.href
        const linkPage = linkPageOf(token.href, words, picture)

        return linkPage ? `${html}${linkPageIconHtml(linkPage)}` : html
      },
      heading ({ tokens, depth }) {
        const id = headingIds[headings]
        const bookmark = headingBookmarks[headings]

        headings += 1
        const level = _headingLevel(headingsAbove, depth)
        const idAttribute = id ? ` id="${_escape(id)}"` : ''
        const html = `<h${level}${idAttribute}>${this.parser.parseInline(tokens)}</h${level}>`

        if (!bookmark) {
          return `${html}\n`
        }

        const text = this.parser.parseInline(tokens, this.parser.textRenderer)

        return `<div class="app-guide-heading"><div class="app-guide-heading-row app-guide-heading-row--sub">${html}${headingControlsHtml(bookmark, text, csrf)}</div>${bookmarkedToHtml(bookmark)}</div>\n`
      }
    }
  })

  return renderer.parse(markdown ?? '', { async: false })
}

export {
  renderMarkdownFallback
}
