export const PAGE_SIZE = 20

/** The page asked for in the address, kept inside what there is. */
export function pageOf(asked: string | undefined, total: number) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const page = Math.min(Math.max(1, Math.trunc(Number(asked)) || 1), pages)
  return { page, pages, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }
}

/** An address with these values, leaving out the empty ones. */
export function hrefWith(path: string, values: Record<string, string | number | undefined>) {
  const query = new URLSearchParams()
  for (const [name, value] of Object.entries(values)) if (value) query.set(name, String(value))
  const text = query.toString()
  return text ? `${path}?${text}` : path
}
