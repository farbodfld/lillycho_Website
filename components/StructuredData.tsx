/** Facts about the page for search engines, as JSON-LD. */
export function StructuredData({ things }: { things: object[] }) {
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': things })
  // A name typed in the panel must not be able to close the script.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json.replace(/</g, '\\u003c') }} />
}
