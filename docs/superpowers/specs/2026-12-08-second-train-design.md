# Second Daily Train — Design

**Date:** 2026-12-08
**Size:** Small change

## Intent
The game now runs two trains a day. The Train Schedule page needs a second train per day so admins can assign it alongside the first.

## Goals
- Each day has Train 1 and Train 2, each with its own Captain, First Mate, boarding time and Captain's Log.
- Only admins can edit either train, as today.
- Both trains are on the same page. Within each day card they sit side by side on desktop and stack on mobile.
- Train 2's per-day captain lines (MVP, Capture, Kills…) mirror Train 1's for now.

## Non-goals
- No new role names. Both trains use Captain / First Mate.
- Train 2's captain lines can't be edited in the app. They'll be changed in code later, once decided.
- No toggle to turn Train 2 on or off.

## Approaches considered
1. Train 2 lines editable by admins in the app, with blank meaning "same as Train 1".
2. **Hardcoded in code, mirroring Train 1 for now (chosen).** Keeps translations, has the fewest moving parts, and changing the lines later is a small code edit.
3. Lines editable for both trains. Rejected because Train 1's lines aren't changing, and this would lose their translations.

## Design
- **Data:** migration adds `train smallint NOT NULL DEFAULT 1 CHECK (train IN (1, 2))` to `train_schedule`. Existing rows become Train 1. No unique constraint is added (there isn't one on date today, and existing data could have duplicates).
- **Hook (`useTrainSchedule`):** maps `train` onto `TrainEntry`, and `saveEntry` takes and writes a `train` value.
- **Page (`TrainSchedule.tsx`):** entries are looked up by `date + train`. Each day card keeps its VS-day header, then a `grid-cols-1 md:grid-cols-2` with one panel per train. Each panel has a "Train 1" / "Train 2" label, its own Edit/Set button (admins only), Captain + source line, First Mate + rotation, boarding time and log. The edit modal's title includes which train is being edited.
- **Captain lines:** add `CAPTAIN_SOURCE_KEYS_TRAIN2`, set to the same keys as Train 1 for now, with a comment marking it as the place to change them later.
- **i18n:** add `schedule.train` ("Train {{n}}") to en, es, ko and pt-BR.
- **Member delete cleanup:** no change needed. Both cleanups already clear the member from every `train_schedule` row.

```
Desktop                                   Mobile
┌ VS Day 1  [TODAY] ───────────────────┐  ┌ VS Day 1 [TODAY] ────┐
│ Train 1        [Edit]│ Train 2  [Set]│  │ Train 1       [Edit] │
│ CAPTAIN  FIRST MATE  │ CAPTAIN  F.M. │  │ CAPTAIN   FIRST MATE │
│ MVP      Rotation    │ MVP  Rotation │  │ ...                  │
│ Bob      Ann         │               │  │ Train 2        [Set] │
│ Boarding 14:00       │               │  │ ...                  │
└──────────────────────────────────────┘  └──────────────────────┘
```

## Left to the builder
- Exact styling of the divider between the two train panels.
