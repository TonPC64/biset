export interface Person {
  name: string
  percentage: number
}

export const PEOPLE_STORAGE_KEY = 'biset_people'
export const MIN_PEOPLE = 2
export const MAX_PEOPLE = 6

/** Returns a user-facing error message, or null when the people list is valid. */
export function validatePeople(people: Person[]): string | null {
  if (people.length < MIN_PEOPLE) return `Add at least ${MIN_PEOPLE} people`
  if (people.length > MAX_PEOPLE) return `At most ${MAX_PEOPLE} people`
  if (people.some((p) => !p.name.trim())) return 'Every person needs a name'
  const names = people.map((p) => p.name.trim().toLowerCase())
  if (new Set(names).size !== names.length) return 'Names must be unique'
  if (people.some((p) => !Number.isInteger(p.percentage) || p.percentage < 1 || p.percentage > 99))
    return 'Each share must be a whole number from 1 to 99'
  const total = people.reduce((sum, p) => sum + p.percentage, 0)
  if (total !== 100) return `Total ${total}% — needs 100%`
  return null
}

/** Saved people, or null if not set up yet (or storage is unavailable/corrupt). */
export function loadPeople(): Person[] | null {
  try {
    const raw = localStorage.getItem(PEOPLE_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    const people = parsed.map((p) => ({
      name: String(p?.name ?? ''),
      percentage: Number(p?.percentage)
    }))
    return validatePeople(people) === null ? people : null
  } catch {
    return null
  }
}

export function savePeople(people: Person[]): void {
  const clean = people.map((p) => ({ name: p.name.trim(), percentage: p.percentage }))
  try {
    localStorage.setItem(PEOPLE_STORAGE_KEY, JSON.stringify(clean))
  } catch {
    // ponytail: storage blocked (private mode) — settings last for this session only
  }
}
