/**
 * Reduces HTML to the few tags a product description may contain.
 *
 * Used when an admin saves a description and by scripts/scrape.ts when the
 * catalogue is imported, so there is one list. Every tag that comes out is
 * rebuilt here without attributes, and every other angle bracket is escaped, so
 * no input — however broken — can come out as live markup.
 */
const ALLOWED_TAGS = new Set(['p', 'strong', 'em', 'br', 'ul', 'ol', 'li'])

export function sanitizeDescription(html: string): string {
  const source = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
    // The old shop drew emoji as images; the emoji itself is in `alt`.
    .replace(/<img[^>]*\balt="([^"]*)"[^>]*>/gi, '$1')

  let out = ''
  let last = 0
  for (const match of source.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^<>]*>/g)) {
    out += escapeAngles(source.slice(last, match.index))
    last = match.index + match[0].length
    const tag = match[2].toLowerCase()
    if (ALLOWED_TAGS.has(tag)) out += tag === 'br' ? '<br />' : `<${match[1]}${tag}>`
  }
  out += escapeAngles(source.slice(last))

  return out
    .replace(/<p>(?:\s|&nbsp;|<br \/>)*<\/p>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const escapeAngles = (text: string) => text.replace(/</g, '&lt;').replace(/>/g, '&gt;')
