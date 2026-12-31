import { describe, it, expect } from 'vitest'
import { mapTrainRow, entryKey, indexEntries, captainSourceKey, mapDefenderRow, defenderKey, indexDefenders } from './trainSchedule'
import type { TrainEntry } from './types'

function entry(id: string, date: string, train: 1 | 2, created_at = ''): TrainEntry {
  return { id, date, train, conductor: '', vip: '', boardingHour: null, created_at, updated_at: '' }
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

  it('picks the newest duplicate for a date+train regardless of row order', () => {
    const older = entry('old', d, 1, '2026-12-01T00:00:00Z')
    const newer = entry('new', d, 1, '2026-12-02T00:00:00Z')
    expect(indexEntries([older, newer]).get(entryKey(d, 1))?.id).toBe('new')
    expect(indexEntries([newer, older]).get(entryKey(d, 1))?.id).toBe('new')
  })

  it('breaks created_at ties by id so the choice is stable', () => {
    const a = entry('a', d, 1, '2026-12-01T00:00:00Z')
    const b = entry('b', d, 1, '2026-12-01T00:00:00Z')
    expect(indexEntries([a, b]).get(entryKey(d, 1))?.id).toBe('b')
    expect(indexEntries([b, a]).get(entryKey(d, 1))?.id).toBe('b')
  })
})

describe('captainSourceKey', () => {
  it('returns Train 1 sources by VS day', () => {
    expect(captainSourceKey(1, 0)).toBe('schedule.sourceMvp')
  })

  it('uses the Train 2 sources by VS day, wrapping each week', () => {
    const expected = [
      'schedule.sourceDonations',
      'schedule.sourceCapture',
      'schedule.sourceKills',
      'schedule.sourceDonations',
      'schedule.sourceDonations',
      'schedule.sourceAboveAndBeyond',
      'schedule.sourceAllianceRotation',
    ]
    for (let i = 0; i < 14; i++) {
      expect(captainSourceKey(2, i)).toBe(expected[i % 7])
    }
  })

  it('leaves Train 1 sources unchanged', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(i => captainSourceKey(1, i))).toEqual([
      'schedule.sourceMvp',
      'schedule.sourceCapture',
      'schedule.sourceKills',
      'schedule.sourceAboveAndBeyond',
      'schedule.sourceAboveAndBeyond',
      'schedule.sourceGoldTycoon',
      'schedule.sourceAllianceRandom',
    ])
  })
})

describe('mapDefenderRow', () => {
  it('maps DB columns onto TrainDefender', () => {
    expect(mapDefenderRow({ day_index: 3, train: 2, member_id: 'm1' })).toEqual({ dayIndex: 3, train: 2, memberId: 'm1' })
  })

  it('treats an unknown train as Train 1', () => {
    expect(mapDefenderRow({ day_index: 0, train: null, member_id: 'm1' }).train).toBe(1)
  })
})

describe('indexDefenders', () => {
  it('keys each defender by day and train', () => {
    const index = indexDefenders([
      { dayIndex: 0, train: 1, memberId: 'a' },
      { dayIndex: 0, train: 2, memberId: 'b' },
    ])
    expect(index.get(defenderKey(0, 1))?.memberId).toBe('a')
    expect(index.get(defenderKey(0, 2))?.memberId).toBe('b')
    expect(index.get(defenderKey(1, 1))).toBeUndefined()
  })
})
