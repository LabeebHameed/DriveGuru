/** Pure helpers shared by the admin list pages (Students, Instructors, Vehicles). */

/** The first value of a Next.js search param (which may be an array), empty strings treated as missing. */
export const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined

/** Case-insensitive "contains" across any of the given fields. An empty query matches everything. */
export function matchesSearch(q: string | undefined, ...fields: (string | null | undefined)[]): boolean {
  const term = q?.trim().toLowerCase()
  if (!term) return true
  return fields.some((f) => f?.toLowerCase().includes(term))
}

/** Clamp page numbers after filtering so a stale URL never produces a blank table. */
export function pageBounds(total: number, requested?: string) {
  const size = 10
  const pages = Math.ceil(total / size)
  const current = Math.max(1, Math.min(pages, Math.floor(Number(requested)) || 1))
  const start = (current - 1) * size
  const end = Math.min(total, start + size)
  return { start, end, current, pages }
}
