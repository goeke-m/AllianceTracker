import { describe, it, expect } from 'vitest'
import { mapTrainRow, entryKey, indexEntries, captainSourceKey } from './trainSchedule'
import type { TrainEntry } from './types'

function entry(id: string, date: string, train: 1 | 2): TrainEntry {
  return { id, date, train, conductor: '', vip: '', boardingHour: null, created_at: '', updated_at: '' }
}

describe('mapTrainRow', () => {
  it('maps DB columns onto TrainEntry', () => {
    const row = {
      id: 'a',
      Date: '2026-12-08 00:00:00+00',
      Conductor: 'm1',
      VIP: null,
      notes: null,
      boarding_hour: 14,
      train: 2,
    }
    expect(mapTrainRow(row)).toMatchObject({
      id: 'a',
      date: '2026-12-08',
      conductor: 'm1',
      vip: '',
      boardingHour: 14,
      train: 2,
    })
  })

  it('treats a missing or null train as Train 1', () => {
    expect(mapTrainRow({ id: 'a', Date: '2026-12-08' }).train).toBe(1)
    expect(mapTrainRow({ id: 'a', Date: '2026-12-08', train: null }).train).toBe(1)
  })
})

describe('indexEntries', () => {
  const d = '2026-12-08'

  it('keeps Train 1 and Train 2 on the same date separate', () => {
    const idx = indexEntries([entry('t1', d, 1), entry('t2', d, 2)])
    expect(idx.get(entryKey(d, 1))?.id).toBe('t1')
    expect(idx.get(entryKey(d, 2))?.id).toBe('t2')
  })

  it('leaves Train 1 empty when only Train 2 exists', () => {
    const idx = indexEntries([entry('t2', d, 2)])
    expect(idx.get(entryKey(d, 1))).toBeUndefined()
    expect(idx.get(entryKey(d, 2))?.id).toBe('t2')
  })

  it('keeps the first entry when a date+train is duplicated', () => {
    const idx = indexEntries([entry('x', d, 1), entry('y', d, 1)])
    expect(idx.get(entryKey(d, 1))?.id).toBe('x')
  })
})

describe('captainSourceKey', () => {
  it('returns Train 1 sources by VS day', () => {
    expect(captainSourceKey(1, 0)).toBe('schedule.sourceMvp')
  })

  it('mirrors Train 1 for Train 2, including the rest day', () => {
    for (let i = 0; i < 14; i++) {
      expect(captainSourceKey(2, i)).toBe(captainSourceKey(1, i))
    }
    expect(captainSourceKey(2, 6)).toBe('schedule.sourceAllianceRandom')
  })
})
