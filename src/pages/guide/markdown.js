import { Marked, TextRenderer } from 'marked'

// The palette is shared with the client-side editor, so the server-rendered
// viewer colours the same spans the same way.
import { bookmarkedToHtml, headingControlsHtml } from '../../constants/heading-bookmarks.js'
import { imagePlaceholderHtml, isUnservedImage } from '../../constants/guide-images.js'
import { linkPageFinder, linkPageIconHtml } from '../../constants/link-pages.js'
import { NEW_TAB_TEXT, opensInNewTab } from '../../constants/new-tab-links.js'
import { COLOURED_SPAN, colourClass } from '../../constants/text-colours.js'
import { relativeHref } from '../common/relative-href.js'

const SAFE_ABSOLUTE_LINK = /^(https?:|mailto:)/i

// The JSON escape for `<`: a backslash, then 'u003c'.
const ESCAPED_LESS_THAN = String.raw`\u003c`

// The bare inline formatting tags the guides' source documents use. Only these
// exact tags, with no attributes, are passed through.
const FORMATTING_TAG = /(<\/?(?:u|b|strong|em|i|br)\s*\/?>)/gi

// The entities the guides' Markdown writes for characters in words, as a
// reader of the words (the API, the viewer) has them.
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
 * addresses are dropped. A picture the UI cannot serve is a placeholder that
 * says so. A link out of the hub opens in a new tab, saying so.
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

    if (isUnservedImage(safe)) {
      return imagePlaceholderHtml(text)
    }

    const titleAttribute = title ? ` title="${_escape(title)}"` : ''

    return `<img src="${_escape(safe)}" alt="${_escape(text)}"${titleAttribute} loading="lazy">`
  }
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
 * Renders guide Markdown to HTML for the server-side fallback, shown until
 * (or without) the client viewer.
 *
 * @param {string} markdown
 * @param {object} [options]
 * @param {string[]} [options.headingIds] - The ids to give the headings, in
 *   order, so the guide's links to them work without the client viewer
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
        const idAttribute = id ? ` id="${_escape(id)}"` : ''
        const html = `<h${depth}${idAttribute}>${this.parser.parseInline(tokens)}</h${depth}>`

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

/**
 * Serialise a value for a `<script type="application/json">` element. `<`
 * is escaped so the content can't close the element or open a comment.
 *
 * @param {unknown} value
 * @returns {string} JSON that is safe to output unescaped inside the script
 */
function jsonScript (value) {
  return JSON.stringify(value).replaceAll('<', ESCAPED_LESS_THAN)
}

export {
  jsonScript,
  renderMarkdownFallback
}
