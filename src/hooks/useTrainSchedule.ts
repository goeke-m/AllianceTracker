import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { logError } from '../lib/errorLog'
import { getWeekDates } from '../lib/vsDate'
import { mapDefenderRow, mapTrainRow } from '../lib/trainSchedule'
import type { Member, TrainDefender, TrainEntry, TrainNumber } from '../lib/types'

export function useTrainSchedule(weekOffset = 0) {
  const [members, setMembers] = useState<Member[]>([])
  const [entries, setEntries] = useState<TrainEntry[]>([])
  const [defenders, setDefenders] = useState<TrainDefender[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const weekDates = getWeekDates(weekOffset)
  const startDate = weekDates[0]
  const endDate = weekDates[weekDates.length - 1]

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [
        { data: memberRecords, error: membersError },
        { data: entryRecords, error: entriesError },
        { data: defenderRecords, error: defendersError },
      ] = await Promise.all([
        supabase.from('members').select('*').order('name'),
        supabase
          .from('train_schedule')
          .select('*')
          .gte('Date', `${startDate} 00:00:00`)
          .lte('Date', `${endDate} 23:59:59`)
          .order('Date'),
        supabase.from('train_defenders').select('*'),
      ])
      if (membersError) throw membersError
      if (entriesError) throw entriesError
      if (defendersError) throw defendersError
      setMembers((memberRecords ?? []) as Member[])
      setEntries((entryRecords ?? []).map((e) => mapTrainRow(e as Record<string, unknown>)))
      setDefenders((defenderRecords ?? []).map((d) => mapDefenderRow(d as Record<string, unknown>)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load schedule')
      logError('useTrainSchedule.fetchData', err)
    } finally {
      setLoading(false)
    }
  }, [startDate, endDate])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  async function saveEntry(
    date: string,
    train: TrainNumber,
    conductorId: string,
    vipId: string,
    notes: string,
    boardingHour: number | null,
    existingId?: string
  ): Promise<void> {
    const data = { Date: date, Conductor: conductorId || null, VIP: vipId || null, notes, boarding_hour: boardingHour, train }
    if (existingId) {
      const { error } = await supabase.from('train_schedule').update(data).eq('id', existingId)
      if (error) throw error
    } else {
      const { error } = await supabase.from('train_schedule').insert(data)
      if (error) throw error
    }
    await fetchData()
  }

  async function deleteEntry(id: string): Promise<void> {
    const { error } = await supabase.from('train_schedule').delete().eq('id', id)
    if (error) throw error
    await fetchData()
  }

  // Assign (or clear, with an empty memberId) the fixed defender for a slot.
  async function saveDefender(dayIndex: number, train: TrainNumber, memberId: string): Promise<void> {
    if (memberId) {
      const { error } = await supabase
        .from('train_defenders')
        .upsert(
          { day_index: dayIndex, train, member_id: memberId, updated_at: new Date().toISOString() },
          { onConflict: 'day_index,train' }
        )
      if (error) throw error
    } else {
      const { error } = await supabase.from('train_defenders').delete().eq('day_index', dayIndex).eq('train', train)
      if (error) throw error
    }
    // Update locally rather than refetching: avoids flashing the whole schedule
    // into its loading state on every select change.
    setDefenders(prev => [
      ...prev.filter(d => !(d.dayIndex === dayIndex && d.train === train)),
      ...(memberId ? [{ dayIndex, train, memberId }] : []),
    ])
  }

  // Fill empty VIP slots of the viewed week from the defender assignments.
  // Same function the Friday pg_cron job runs. Returns the number filled.
  async function fillDefenders(): Promise<number> {
    const { data, error } = await supabase.rpc('populate_week_defenders', { p_week_start: startDate })
    if (error) throw error
    await fetchData()
    return typeof data === 'number' ? data : 0
  }

  return {
    members,
    entries,
    defenders,
    weekDates,
    loading,
    error,
    saveEntry,
    deleteEntry,
    saveDefender,
    fillDefenders,
    refresh: fetchData,
  }
}
