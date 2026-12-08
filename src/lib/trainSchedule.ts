import type { TrainEntry, TrainNumber } from './types'

export const TRAIN_NUMBERS: readonly TrainNumber[] = [1, 2]

// Captain source per day, in displayed card order (VS Day 1 … VS Rest Day)
const CAPTAIN_SOURCE_KEYS = [
  'schedule.sourceMvp',
  'schedule.sourceCapture',
  'schedule.sourceKills',
  'schedule.sourceAboveAndBeyond',
  'schedule.sourceAboveAndBeyond',
  'schedule.sourceGoldTycoon',
  'schedule.sourceAllianceRandom',
] as const

// TODO: Train 2 sources TBD — mirrors Train 1 until decided
const CAPTAIN_SOURCE_KEYS_TRAIN2 = [
  'schedule.sourceMvp',
  'schedule.sourceCapture',
  'schedule.sourceKills',
  'schedule.sourceAboveAndBeyond',
  'schedule.sourceAboveAndBeyond',
  'schedule.sourceGoldTycoon',
  'schedule.sourceAllianceRandom',
] as const

export function captainSourceKey(train: TrainNumber, dayIndex: number): string {
  const keys = train === 2 ? CAPTAIN_SOURCE_KEYS_TRAIN2 : CAPTAIN_SOURCE_KEYS
  return keys[dayIndex % 7]
}

export function mapTrainRow(row: Record<string, unknown>): TrainEntry {
  const str = (k: string) => (typeof row[k] === 'string' ? (row[k] as string) : '')
  return {
    ...(row as unknown as TrainEntry),
    date: str('Date').slice(0, 10),
    conductor: str('Conductor'),
    vip: str('VIP'),
    notes: typeof row.notes === 'string' ? row.notes : undefined,
    boardingHour: typeof row.boarding_hour === 'number' ? row.boarding_hour : null,
    train: row.train === 2 ? 2 : 1,
  }
}

export function entryKey(date: string, train: TrainNumber): string {
  return `${date}#${train}`
}

// Legacy data can hold several rows for one date+train. Pick the newest
// (created_at, then id) so the choice doesn't depend on DB row order.
function isNewer(a: TrainEntry, b: TrainEntry): boolean {
  if (a.created_at !== b.created_at) return a.created_at > b.created_at
  return a.id > b.id
}

export function indexEntries(entries: TrainEntry[]): Map<string, TrainEntry> {
  const map = new Map<string, TrainEntry>()
  for (const e of entries) {
    const key = entryKey(e.date, e.train)
    const current = map.get(key)
    if (!current || isNewer(e, current)) map.set(key, e)
  }
  return map
}
