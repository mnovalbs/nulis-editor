import type { Editor } from '@tiptap/core'

/**
 * HTML of the document, as handed to `onChange`.
 *
 * An empty document is an empty string, so `required` checks and database
 * columns behave as they would with a plain textarea. The blank paragraph
 * Tiptap keeps after a closing table or image (so there is somewhere to click)
 * is an editing aid, not content, and is left out.
 */
export function getCleanHTML(editor: Editor): string {
  // Not editor.isEmpty, which also calls a new table with blank cells empty.
  let blank = true
  editor.state.doc.forEach((node) => (blank &&= node.isTextblock && node.content.size === 0))
  if (blank) return ''
  return editor.getHTML().replace(/<p><\/p>$/, '')
}

const BLOCK_END =
  /(<\/(?:p|h[1-6]|ul|ol|li|blockquote|pre|table|tbody|tr|td|th|colgroup)>|<(?:hr|ul|ol|blockquote|table|tbody|tr)(?: [^>]*)?>)(?=<(?!\/(?:li|td|th)>))/g

/** Puts each block on its own line so the HTML view is readable. Text is never touched. */
export function formatHTML(html: string): string {
  return html.replace(BLOCK_END, '$1\n')
}

const SAFE_PROTOCOL = /^(https?|mailto|tel):/i

/**
 * Turns what people type into a link target, or returns null when it is not one.
 * `example.com` becomes `https://example.com`, `a@b.co` becomes `mailto:a@b.co`.
 */
export function normalizeUrl(input: string): string | null {
  const value = input.trim()
  if (!value || /\s/.test(value)) return null
  if (/^(\/|#|\?|\.\.?\/)/.test(value)) return value
  if (SAFE_PROTOCOL.test(value)) return value
  if (/^[^@/:]+@[^@/:]+\.[^@/:]+$/.test(value)) return `mailto:${value}`
  // "localhost:3000" and "example.com:8080/a" have a port, not a protocol.
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(value)) return null
  if (/^(localhost|[^/:]+\.[^/:]+)(:\d+)?([/?#].*)?$/i.test(value)) return `https://${value}`
  return null
}

/** Elements whose content is lost when Tiptap does not know them. Others, like div, keep their text. */
const LOSSY = /<(iframe|video|audio|object|embed|svg|canvas|math|script|style|form|input|select|textarea|button)(?=[\s/>])/gi

export interface UnsupportedElement {
  line: number
  tag: string
}

/** Finds elements in hand-written HTML that the editor is about to drop. */
export function findUnsupported(source: string, isSupported: (tag: string) => boolean): UnsupportedElement[] {
  return source.split('\n').flatMap((text, index) =>
    Array.from(text.matchAll(LOSSY), (match) => match[1]!.toLowerCase())
      .filter((tag) => !isSupported(tag))
      .map((tag) => ({ line: index + 1, tag })),
  )
}

/** Whether any extension in this editor reads the given element. */
export function supportsTag(editor: Editor, tag: string): boolean {
  const { nodes, marks } = editor.schema
  return [...Object.values(nodes), ...Object.values(marks)].some((type) =>
    type.spec.parseDOM?.some((rule) => rule.tag?.split(',').some((selector) => selector.trim().match(/^[\w-]+/)?.[0] === tag)),
  )
}
