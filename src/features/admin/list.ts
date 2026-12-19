/** Pure helpers shared by the admin list pages (Students, Instructors, Vehicles). */

/** The first value of a Next.js search param (which may be an array), empty strings treated as missing. */
export const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined

/** Case-insensitive "contains" across any of the given fields. An empty query matches everything. */
export function matchesSearch(q: string | undefined, ...fields: (string | null | undefined)[]): boolean {
  const term = q?.trim().toLowerCase()
  if (!term) return true
  return fields.some((f) => f?.toLowerCase().includes(term))
}
