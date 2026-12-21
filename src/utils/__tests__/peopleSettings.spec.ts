import { describe, it, expect, beforeEach } from 'vitest'
import { validatePeople, loadPeople, savePeople, PEOPLE_STORAGE_KEY } from '../peopleSettings'

describe('validatePeople', () => {
  it('accepts two named people whose shares total 100', () => {
    expect(
      validatePeople([
        { name: 'A', percentage: 65 },
        { name: 'B', percentage: 35 }
      ])
    ).toBeNull()
  })

  it('rejects shares that do not total 100', () => {
    expect(
      validatePeople([
        { name: 'A', percentage: 60 },
        { name: 'B', percentage: 30 }
      ])
    ).toMatch(/100/)
  })

  it('rejects blank names', () => {
    expect(
      validatePeople([
        { name: '  ', percentage: 50 },
        { name: 'B', percentage: 50 }
      ])
    ).toMatch(/name/i)
  })

  it('rejects duplicate names, ignoring case and spaces', () => {
    expect(
      validatePeople([
        { name: 'Ann', percentage: 50 },
        { name: ' ann ', percentage: 50 }
      ])
    ).toMatch(/unique|same/i)
  })

  it('rejects fewer than two people', () => {
    expect(validatePeople([{ name: 'A', percentage: 100 }])).toMatch(/2/)
  })

  it('rejects more than six people', () => {
    const seven = Array.from({ length: 7 }, (_, i) => ({
      name: `P${i}`,
      percentage: i === 0 ? 94 : 1
    }))
    expect(validatePeople(seven)).toMatch(/6/)
  })

  it('rejects shares that are not whole numbers from 1 to 99', () => {
    expect(
      validatePeople([
        { name: 'A', percentage: 100 },
        { name: 'B', percentage: 0 }
      ])
    ).toMatch(/1.*99/)
    expect(
      validatePeople([
        { name: 'A', percentage: 50.5 },
        { name: 'B', percentage: 49.5 }
      ])
    ).toMatch(/1.*99/)
  })
})

describe('loadPeople / savePeople', () => {
  beforeEach(() => localStorage.clear())

  it('returns null when nothing has been set up', () => {
    expect(loadPeople()).toBeNull()
  })

  it('round-trips saved people with names trimmed', () => {
    savePeople([
      { name: ' Ton ', percentage: 65 },
      { name: 'Amm', percentage: 35 }
    ])
    expect(loadPeople()).toEqual([
      { name: 'Ton', percentage: 65 },
      { name: 'Amm', percentage: 35 }
    ])
  })

  it('treats corrupt or invalid saved data as not set up', () => {
    localStorage.setItem(PEOPLE_STORAGE_KEY, '{not json')
    expect(loadPeople()).toBeNull()
    localStorage.setItem(PEOPLE_STORAGE_KEY, JSON.stringify([{ name: 'A', percentage: 10 }]))
    expect(loadPeople()).toBeNull()
  })
})
