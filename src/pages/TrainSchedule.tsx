import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { useTrainSchedule } from '../hooks/useTrainSchedule'
import { useAuth } from '../hooks/useAuth'
import { logError } from '../lib/errorLog'
import { getActiveVsDateStr } from '../lib/vsDate'
import { TRAIN_NUMBERS, captainSourceKey, entryKey, indexEntries } from '../lib/trainSchedule'
import type { TrainNumber } from '../lib/types'

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => i)

const DEFENDER_ROTATION = [
  'Tricky100original',
  'BaconALcH3MiST',
  'Gilletparballes',
  'Gigiyy',
  'Ares',
  '가이아Gaiavoid',
  'Ruthless Cajun',
  'TriggerPull',
]

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${m}/${d}/${y.slice(2)}`
}

function getVsDayLabel(index: number, t: TFunction): string {
  const cycleIndex = index % 7
  return cycleIndex === 6 ? t('schedule.vsRestDay') : t('schedule.vsDay', { n: cycleIndex + 1 })
}

interface EditState {
  date: string
  train: TrainNumber
  existingId?: string
  conductorId: string
  vipId: string
  notes: string
  boardingHour: number | null
}

export function TrainSchedule() {
  const { t } = useTranslation()
  const { isAdmin } = useAuth()
  const [weekOffset, setWeekOffset] = useState(0)
  const { members, entries, weekDates, loading, error, saveEntry, deleteEntry } = useTrainSchedule(weekOffset)
  const [editState, setEditState] = useState<EditState | null>(null)
  const [showRotationInfo, setShowRotationInfo] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const todayStr = getActiveVsDateStr()

  const entryIndex = indexEntries(entries)

  function openEdit(date: string, train: TrainNumber) {
    const existing = entryIndex.get(entryKey(date, train))
    setEditState({
      date,
      train,
      existingId: existing?.id,
      conductorId: existing?.conductor ?? '',
      vipId: existing?.vip ?? '',
      notes: existing?.notes ?? '',
      boardingHour: existing?.boardingHour ?? null,
    })
    setSaveError(null)
  }

  async function handleSave() {
    if (!editState) return
    setSaving(true)
    setSaveError(null)
    try {
      await saveEntry(editState.date, editState.train, editState.conductorId, editState.vipId, editState.notes, editState.boardingHour, editState.existingId)
      setEditState(null)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t('common.saveFailed'))
      logError('TrainSchedule.handleSave', err)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!editState?.existingId) return
    setSaving(true)
    try {
      await deleteEntry(editState.existingId)
      setEditState(null)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t('common.deleteFailed'))
      logError('TrainSchedule.handleDelete', err)
    } finally {
      setSaving(false)
    }
  }

  function getMemberName(id: string): string {
    return members.find(m => m.id === id)?.name ?? '—'
  }

  return (
    <div className="p-4 pb-24">
      <div className="flex items-start justify-between mb-1 gap-2">
        <h1 className="text-xl font-bold text-game-primary">{t('schedule.title')}</h1>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowRotationInfo(true)}
            className="text-game-standard hover:text-white transition-colors text-sm flex items-center gap-1"
            title={t('schedule.defenderRotationTitleAttr')}
          >
            <span>{t('schedule.defenderRotationLabel')}</span>
            <span>ⓘ</span>
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between mb-3 text-sm">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWeekOffset(o => o - 1)}
            aria-label={t('schedule.prevWeek')}
            title={t('schedule.prevWeek')}
            className="px-2 py-0.5 rounded border border-game-accent text-game-standard hover:text-white transition-colors"
          >
            ‹
          </button>
          <span className="text-gray-300 text-xs">
            {formatDate(weekDates[0])} – {formatDate(weekDates[weekDates.length - 1])}
          </span>
          <button
            type="button"
            onClick={() => setWeekOffset(o => o + 1)}
            aria-label={t('schedule.nextWeek')}
            title={t('schedule.nextWeek')}
            className="px-2 py-0.5 rounded border border-game-accent text-game-standard hover:text-white transition-colors"
          >
            ›
          </button>
        </div>
        {weekOffset !== 0 && (
          <button
            type="button"
            onClick={() => setWeekOffset(0)}
            className="text-xs text-game-standard border border-game-standard rounded px-2 py-0.5 hover:bg-game-standard hover:text-white transition-colors"
          >
            {t('schedule.thisWeek')}
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center min-h-[50vh]">
          <p className="text-gray-400 animate-pulse">{t('profileBar.loadingText')}</p>
        </div>
      ) : error ? (
        <p className="text-game-highlight text-sm">{error}</p>
      ) : (
      <div className="space-y-2">
        {weekDates.map((date, index) => {
          const isToday = date === todayStr

          return (
            <div
              key={date}
              className={`bg-game-card border rounded-xl p-3 ${isToday ? 'border-game-primary' : 'border-game-accent'}`}
            >
              {/* Date header */}
              <div className="flex items-center gap-2 mb-2">
                <span className="text-game-primary font-bold text-sm">{getVsDayLabel(index, t)}</span>
                {isToday && (
                  <span className="text-xs bg-game-primary text-game-dark font-bold px-1.5 py-0.5 rounded">
                    {t('schedule.today')}
                  </span>
                )}
              </div>

              {/* One panel per train: side by side on desktop, stacked on mobile */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-0 md:divide-x md:divide-game-accent">
                {TRAIN_NUMBERS.map(train => {
                  const entry = entryIndex.get(entryKey(date, train))
                  return (
                    <div key={train} className={train === 2 ? 'md:pl-3 border-t border-game-accent pt-3 md:border-t-0 md:pt-0' : 'md:pr-3'}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-gray-300 text-xs font-semibold uppercase tracking-wide">{t('schedule.train', { n: train })}</span>
                        {isAdmin && (
                          <button
                            onClick={() => openEdit(date, train)}
                            className="text-xs text-game-standard border border-game-standard rounded px-2 py-0.5 hover:bg-game-standard hover:text-white transition-colors"
                          >
                            {entry ? t('common.edit') : t('schedule.setEntry')}
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                        <div>
                          <span className="text-gray-500 text-xs uppercase tracking-wide">{t('schedule.captainColumnLabel')}</span>
                          <p className="text-gray-400 text-xs italic">{t(captainSourceKey(train, index))}</p>
                          {entry && <p className="text-white font-medium">{getMemberName(entry.conductor)}</p>}
                        </div>
                        <div>
                          <span className="text-gray-500 text-xs uppercase tracking-wide">{t('schedule.firstMateColumnLabel')}</span>
                          <p className="text-gray-400 text-xs italic">{t('schedule.sourceRotation')}</p>
                          {entry && <p className="text-white font-medium">{getMemberName(entry.vip)}</p>}
                        </div>
                        {typeof entry?.boardingHour === 'number' && (
                          <div className="col-span-2 mt-1">
                            <span className="text-gray-300 text-xs">
                              {t('schedule.boardingTimeDisplay', { time: `${String(entry.boardingHour).padStart(2, '0')}:00` })}
                            </span>
                          </div>
                        )}
                        {entry?.notes && (
                          <div className="col-span-2 mt-1">
                            <span className="text-gray-500 text-xs uppercase tracking-wide">{t('schedule.captainsLogLabel')}</span>
                            <p className="text-gray-300 text-xs">{entry.notes}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      )}

      {/* Defender rotation info modal */}
      {showRotationInfo && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-game-card border border-game-accent rounded-2xl w-full max-w-xs p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-game-primary font-bold">{t('schedule.defenderRotationLabel')}</h2>
              <button onClick={() => setShowRotationInfo(false)} className="text-gray-400 hover:text-white text-xl leading-none">
                ×
              </button>
            </div>
            <ol className="space-y-1">
              {DEFENDER_ROTATION.map((name, i) => (
                <li key={name} className="flex items-center gap-2 text-sm">
                  <span className="text-game-primary font-bold w-5 text-right shrink-0">{i + 1}.</span>
                  <span className="text-white">{name}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {/* Edit modal */}
      {editState && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-game-card border border-game-accent rounded-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-game-primary font-bold">
                {getVsDayLabel(weekDates.indexOf(editState.date), t)} {formatDate(editState.date)} · {t('schedule.train', { n: editState.train })}
              </h2>
              <button onClick={() => setEditState(null)} className="text-gray-400 hover:text-white text-xl leading-none">
                ×
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs text-gray-400 uppercase tracking-wide block mb-1">{t('schedule.captainColumnLabel')}</label>
                <select
                  value={editState.conductorId}
                  onChange={e => setEditState(s => s && ({ ...s, conductorId: e.target.value }))}
                  className="w-full bg-game-dark border border-game-accent rounded-lg px-3 py-2 text-white text-sm"
                >
                  <option value="">{t('common.selectMemberPlaceholder')}</option>
                  {members.map(m => (
                    <option key={m.id} value={m.id}>{m.name} ({m.Rank})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs text-gray-400 uppercase tracking-wide block mb-1">{t('schedule.firstMateColumnLabel')}</label>
                <select
                  value={editState.vipId}
                  onChange={e => setEditState(s => s && ({ ...s, vipId: e.target.value }))}
                  className="w-full bg-game-dark border border-game-accent rounded-lg px-3 py-2 text-white text-sm"
                >
                  <option value="">{t('common.selectMemberPlaceholder')}</option>
                  {members.map(m => (
                    <option key={m.id} value={m.id}>{m.name} ({m.Rank})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs text-gray-400 uppercase tracking-wide block mb-1">{t('schedule.boardingTimeLabel')}</label>
                <select
                  value={editState.boardingHour === null ? '' : String(editState.boardingHour)}
                  onChange={e => setEditState(s => s && ({ ...s, boardingHour: e.target.value === '' ? null : Number(e.target.value) }))}
                  className="w-full bg-game-dark border border-game-accent rounded-lg px-3 py-2 text-white text-sm"
                >
                  <option value="">{t('schedule.boardingTimeUnsetOption')}</option>
                  {HOUR_OPTIONS.map(h => (
                    <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs text-gray-400 uppercase tracking-wide block mb-1">{t('schedule.captainsLogLabel')}</label>
                <input
                  type="text"
                  value={editState.notes}
                  onChange={e => setEditState(s => s && ({ ...s, notes: e.target.value }))}
                  placeholder={t('schedule.notesPlaceholder')}
                  className="w-full bg-game-dark border border-game-accent rounded-lg px-3 py-2 text-white text-sm placeholder-gray-600"
                />
              </div>
            </div>

            {saveError && <p className="text-game-highlight text-sm">{saveError}</p>}

            <div className="flex gap-2 pt-1">
              {editState.existingId && (
                <button
                  onClick={handleDelete}
                  disabled={saving}
                  className="flex-none text-sm text-game-highlight border border-game-highlight rounded-lg px-3 py-2 hover:bg-game-highlight hover:text-white transition-colors disabled:opacity-50"
                >
                  {t('common.delete')}
                </button>
              )}
              <button
                onClick={() => setEditState(null)}
                disabled={saving}
                className="flex-1 text-sm text-gray-400 border border-gray-600 rounded-lg py-2 hover:bg-gray-700 transition-colors disabled:opacity-50"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 text-sm bg-game-standard text-white rounded-lg py-2 font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {saving ? t('common.saving') : t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
