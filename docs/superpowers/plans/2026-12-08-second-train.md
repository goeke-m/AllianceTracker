# Second Daily Train Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let admins schedule two trains per day on the Train Schedule page.

**Architecture:** Add a `train` column (1|2, default 1) to `train_schedule`. Pure helpers in a new `src/lib/trainSchedule.ts` map DB rows, index entries by date+train and choose the captain-source key per train. `TrainSchedule.tsx` renders two train panels per day card (side by side on md+, stacked below that).

**Tech Stack:** React + TypeScript + Vite, Tailwind, Supabase (Postgres migrations), react-i18next, Vitest (node env, `src/**/*.test.ts`).

**Spec:** `docs/superpowers/specs/2026-12-08-second-train-design.md`

## Global Constraints

- Work on a new branch `feat/second-train`, branched from `main`.
- `train` column: `smallint NOT NULL DEFAULT 1 CHECK (train IN (1, 2))`. No unique constraint.
- Role labels are unchanged (`schedule.captainColumnLabel` / `schedule.firstMateColumnLabel`).
- Train 2 captain sources mirror Train 1 exactly for now, in a separate, commented constant.
- Edit buttons only render when `isAdmin`.
- New i18n key `schedule.train` = "Train {{n}}" (en). Translate for es / ko / pt-BR.
- After code changes, run `graphify update .` (CLAUDE.md).

## Review Focus

- Existing rows with no `train` value in the mapped data → treated as Train 1 (`mapTrainRow` test).
- A day with a Train 2 entry but no Train 1 entry → Train 1 panel is empty and shows "Set", and Train 2 shows its data (`indexEntries` test).
- Saving Train 2 must never overwrite the Train 1 row for the same date. It inserts its own row with `train: 2` (`existingId` comes from the date+train lookup).
- Duplicate rows for the same date+train (legacy data) → the first one wins, deterministically (`indexEntries` test).
- Rest day (index 6) for Train 2 → shows the same source as Train 1 (`captainSourceKey` test).

---

### Task 1: Data layer — migration, types, helpers, hook

**Files:**
- Create: `supabase/migrations/20261208000000_train_schedule_train_number.sql`
- Create: `src/lib/trainSchedule.ts`
- Test: `src/lib/trainSchedule.test.ts`
- Modify: `src/lib/types.ts` (`TrainEntry`)
- Modify: `src/hooks/useTrainSchedule.ts`
- Modify: `src/pages/TrainSchedule.tsx` (move `CAPTAIN_SOURCE_KEYS` out only; the UI changes are in Task 2)

**Interfaces:**
- Produces:
  - `export type TrainNumber = 1 | 2` and `TrainEntry.train: TrainNumber` (types.ts)
  - `export const TRAIN_NUMBERS: readonly TrainNumber[] = [1, 2]`
  - `export function mapTrainRow(row: Record<string, unknown>): TrainEntry`
  - `export function entryKey(date: string, train: TrainNumber): string`
  - `export function indexEntries(entries: TrainEntry[]): Map<string, TrainEntry>` (the first entry per key wins)
  - `export function captainSourceKey(train: TrainNumber, dayIndex: number): string`, which returns the i18n key for `dayIndex % 7`
  - Hook: `saveEntry(date, train: TrainNumber, conductorId, vipId, notes, boardingHour, existingId?)`

- [ ] **Step 1: Write failing tests** in `src/lib/trainSchedule.test.ts`:
  - `mapTrainRow({ id:'a', Date:'2026-12-08 00:00:00+00', Conductor:'m1', VIP:null, notes:null, boarding_hour:14, train:2 })` → `{ date:'2026-12-08', conductor:'m1', vip:'', boardingHour:14, train:2 }` (use toMatchObject)
  - `mapTrainRow` with `train` missing or null → `train === 1`
  - `indexEntries` with T1 and T2 on the same date → `get(entryKey(d,1)).id`/`get(entryKey(d,2)).id` are distinct and correct
  - `indexEntries` with only T2 → `get(entryKey(d,1))` is undefined
  - `indexEntries` with two T1 rows on the same date (ids 'x' then 'y') → returns 'x'
  - `captainSourceKey(1, 0) === 'schedule.sourceMvp'`; `captainSourceKey(2, i) === captainSourceKey(1, i)` for i in 0..13; `captainSourceKey(2, 6) === 'schedule.sourceAllianceRandom'`

- [ ] **Step 2: Run** `npx vitest run src/lib/trainSchedule.test.ts`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement.** Write `src/lib/trainSchedule.ts`: move `CAPTAIN_SOURCE_KEYS` there from `TrainSchedule.tsx` and add `CAPTAIN_SOURCE_KEYS_TRAIN2` with the same 7 keys, plus a comment: `// TODO: Train 2 sources TBD — mirrors Train 1 until decided`. `mapTrainRow` holds the mapping logic that is currently inline in the hook. Update `TrainEntry` in types.ts. In the hook, use `mapTrainRow` and include `train` in the insert/update payload. Write the migration:
  ```sql
  ALTER TABLE "public"."train_schedule"
    ADD COLUMN "train" smallint NOT NULL DEFAULT 1;
  ALTER TABLE "public"."train_schedule"
    ADD CONSTRAINT "train_schedule_train_check" CHECK ("train" IN (1, 2));
  ```
  Temporarily update the `TrainSchedule.tsx` call sites so it still compiles: pass `1` as the train and use `captainSourceKey(1, index)`.

- [ ] **Step 4: Run** `npx vitest run` and `npx tsc -b --noEmit` (or `npm run build`). Expected: all tests pass with no type errors.

- [ ] **Step 5: Commit** `feat(schedule): add train number to train schedule data layer`

---

### Task 2: Two-train UI + i18n

**Files:**
- Modify: `src/pages/TrainSchedule.tsx`
- Modify: `src/locales/en.json`, `es.json`, `ko.json`, `pt-BR.json` (the `schedule` block)

**Interfaces:**
- Consumes: everything Task 1 produces.

- [ ] **Step 1: Implement.**
  - `EditState` gains `train: TrainNumber`, and `openEdit(date, train)` looks up via `entryKey`.
  - The day card keeps its header (VS day label + TODAY badge), with no Edit button there. Below it, render `<div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:divide-x divide-game-accent">` with one panel per `TRAIN_NUMBERS`.
  - Each panel has a header row with `t('schedule.train', { n })` on the left and, if `isAdmin`, an Edit/Set button on the right. The panel body is the existing 2-column Captain / First Mate grid plus boarding time and log, using `captainSourceKey(train, index)`. Give the second panel `md:pl-3` so it clears the divider.
  - The edit modal title reads `{VS day} {date} · {t('schedule.train', { n })}`. `handleSave` passes `editState.train`.
  - Add the `"train"` key to all 4 locales: en "Train {{n}}", es "Tren {{n}}", pt-BR "Trem {{n}}", ko "열차 {{n}}".

- [ ] **Step 2: Run** `npm run build` and `npx vitest run`. Expected: both succeed.

- [ ] **Step 3: Check in the browser** using the run skill / dev server. At ≥768px, the two trains sit side by side in each card. At 375px they stack. Saving Train 2 on a date that has a Train 1 entry leaves Train 1 unchanged. Non-admins see no Edit buttons.

- [ ] **Step 4:** Run `graphify update .`, then commit `feat(schedule): show and edit a second daily train`.

---

**Deploy note:** no manual step is needed. `.github/workflows/deploy.yml` runs on pushes to `main` in the order `test → migrate (supabase db push --linked) → build → deploy`, so the `train` column exists before the new frontend goes live. The migration just has to be committed under `supabase/migrations/`.
