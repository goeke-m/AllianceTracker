import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { useTrainSchedule } from '../hooks/useTrainSchedule'
import { useAuth } from '../hooks/useAuth'
import { logError } from '../lib/errorLog'
import { getActiveVsDateStr } from '../lib/vsDate'
import { TRAIN_NUMBERS, captainSourceKey, defenderKey, entryKey, indexDefenders, indexEntries } from '../lib/trainSchedule'
import type { TrainNumber } from '../lib/types'

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => i)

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
  const { members, entries, defenders, weekDates, loading, error, saveEntry, deleteEntry, saveDefender, fillDefenders } =
    useTrainSchedule(weekOffset)
  const [editState, setEditState] = useState<EditState | null>(null)
  const [showRotationInfo, setShowRotationInfo] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [defenderError, setDefenderError] = useState<string | null>(null)
  const [savingDefender, setSavingDefender] = useState<string | null>(null)
  const [filling, setFilling] = useState(false)
  const [fillMessage, setFillMessage] = useState<{ weekOffset: number; text: string } | null>(null)

  const todayStr = getActiveVsDateStr()

  const entryIndex = indexEntries(entries)
  const defenderIndex = indexDefenders(defenders)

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

  async function handleDefenderChange(dayIndex: number, train: TrainNumber, memberId: string) {
    const key = defenderKey(dayIndex, train)
    setSavingDefender(key)
    setDefenderError(null)
    try {
      await saveDefender(dayIndex, train, memberId)
    } catch (err) {
      setDefenderError(err instanceof Error ? err.message : t('common.saveFailed'))
      logError('TrainSchedule.handleDefenderChange', err)
    } finally {
      setSavingDefender(null)
    }
  }

  async function handleFillDefenders() {
    setFilling(true)
    setFillMessage(null)
    try {
      const count = await fillDefenders()
      setFillMessage({ weekOffset, text: t('schedule.fillDefendersResult', { count }) })
    } catch (err) {
      setFillMessage({ weekOffset, text: err instanceof Error ? err.message : t('common.saveFailed') })
      logError('TrainSchedule.handleFillDefenders', err)
    } finally {
      setFilling(false)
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
        <div className="flex items-center gap-2">
          {weekOffset !== 0 && (
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              className="text-xs text-game-standard border border-game-standard rounded px-2 py-0.5 hover:bg-game-standard hover:text-white transition-colors"
            >
              {t('schedule.thisWeek')}
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={handleFillDefenders}
              disabled={filling || loading}
              title={t('schedule.fillDefendersTitleAttr')}
              className="text-xs text-game-standard border border-game-standard rounded px-2 py-0.5 hover:bg-game-standard hover:text-white transition-colors disabled:opacity-50"
            >
              {filling ? t('common.saving') : t('schedule.fillDefenders')}
            </button>
          )}
        </div>
      </div>
      {fillMessage?.weekOffset === weekOffset && <p className="text-gray-300 text-xs mb-2">{fillMessage.text}</p>}

      {loading ? (
        <div className="flex items-center justify-center min-h-[50vh]">
          <p className="text-gray-400 animate-pulse">{t('profileBar.loadingText')}</p>
        </div>
      ) : error ? (
        <p className="text-game-highlight text-sm">{error}</p>
      ) : (
      // One column per train. On md+ the grid fills column-wise (heading + 7 days per
      // column) so each day's two cards share a row and stay level; on mobile it's a
      // single column in DOM order: all of Train 1, then all of Train 2.
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2 md:grid-flow-col md:grid-rows-[repeat(8,auto)] md:gap-x-4">
        {TRAIN_NUMBERS.flatMap(train => [
          <h2
            key={`heading-${train}`}
            className={`text-game-primary font-bold text-sm uppercase tracking-wide ${train === 2 ? 'mt-4 md:mt-0' : ''}`}
          >
            {t('schedule.train', { n: train })}
          </h2>,
          ...weekDates.map((date, index) => {
            const entry = entryIndex.get(entryKey(date, train))
            const isToday = date === todayStr

            return (
              <div
                key={`${train}-${date}`}
                className={`bg-game-card border rounded-xl p-3 ${isToday ? 'border-game-primary' : 'border-game-accent'}`}
              >
                {/* Date header */}
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-game-primary font-bold text-sm">{getVsDayLabel(index, t)}</span>
                    {isToday && (
                      <span className="text-xs bg-game-primary text-game-dark font-bold px-1.5 py-0.5 rounded">
                        {t('schedule.today')}
                      </span>
                    )}
                  </div>
                  {isAdmin && (
                    <button
                      onClick={() => openEdit(date, train)}
                      className="text-xs text-game-standard border border-game-standard rounded px-2 py-0.5 hover:bg-game-standard hover:text-white transition-colors"
                    >
                      {entry ? t('common.edit') : t('schedule.setEntry')}
                    </button>
                  )}
                </div>

                {/* Entry content */}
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
          }),
        ])}
      </div>
      )}

      {/* Defender assignments modal */}
      {showRotationInfo && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-game-card border border-game-accent rounded-2xl w-full max-w-md p-5 space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-game-primary font-bold">{t('schedule.defenderRotationLabel')}</h2>
              <button
                onClick={() => {
                  setShowRotationInfo(false)
                  setDefenderError(null)
                }}
                className="text-gray-400 hover:text-white text-xl leading-none"
              >
                ×
              </button>
            </div>
            <p className="text-gray-400 text-xs">{t('schedule.defendersHint')}</p>
            <div className="grid grid-cols-[auto_1fr_1fr] gap-x-2 gap-y-2 items-center text-sm">
              <span />
              {TRAIN_NUMBERS.map(train => (
                <span key={train} className="text-game-primary font-bold text-xs uppercase tracking-wide">
                  {t('schedule.train', { n: train })}
                </span>
              ))}
              {Array.from({ length: 7 }, (_, dayIndex) => [
                <span key={`label-${dayIndex}`} className="text-gray-300 text-xs whitespace-nowrap">
                  {getVsDayLabel(dayIndex, t)}
                </span>,
                ...TRAIN_NUMBERS.map(train => {
                  const key = defenderKey(dayIndex, train)
                  const memberId = defenderIndex.get(key)?.memberId ?? ''
                  return isAdmin ? (
                    <select
                      key={key}
                      value={memberId}
                      disabled={savingDefender === key}
                      onChange={e => handleDefenderChange(dayIndex, train, e.target.value)}
                      className="w-full min-w-0 bg-game-dark border border-game-accent rounded-lg px-2 py-1 text-white text-xs disabled:opacity-50"
                    >
                      <option value="">{t('schedule.defenderUnassigned')}</option>
                      {members.map(m => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  ) : (
                    <span key={key} className="text-white truncate">
                      {memberId ? getMemberName(memberId) : '—'}
                    </span>
                  )
                }),
              ])}
            </div>
            {defenderError && <p className="text-game-highlight text-sm">{defenderError}</p>}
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
