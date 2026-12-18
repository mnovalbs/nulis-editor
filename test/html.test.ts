import { describe, expect, it } from 'vitest'
import { formatHTML, normalizeUrl } from '../src/html'

describe('normalizeUrl', () => {
  it.each([
    ['example.com', 'https://example.com'],
    ['example.com:8080/a?b=1', 'https://example.com:8080/a?b=1'],
    ['localhost:3000', 'https://localhost:3000'],
    [' https://example.com ', 'https://example.com'],
    ['halo@example.co.id', 'mailto:halo@example.co.id'],
    ['tel:+62211234', 'tel:+62211234'],
    ['/about', '/about'],
    ['#top', '#top'],
  ])('accepts %s', (input, expected) => expect(normalizeUrl(input)).toBe(expected))

  it.each(['', '   ', 'two words', 'nothing', 'javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,x', 'vbscript:x'])(
    'rejects "%s"',
    (input) => expect(normalizeUrl(input)).toBeNull(),
  )
})

describe('formatHTML', () => {
  it('breaks between blocks and leaves text alone', () => {
    expect(formatHTML('<p>a <strong>b</strong></p><ul><li><p>c</p></li></ul>')).toBe(
      '<p>a <strong>b</strong></p>\n<ul>\n<li><p>c</p></li>\n</ul>',
    )
  })

  it('does not add whitespace inside a code block', () => {
    const pre = '<pre><code>a\n  &lt;p&gt;&lt;/p&gt;</code></pre>'
    expect(formatHTML(pre)).toBe(pre)
  })
})
