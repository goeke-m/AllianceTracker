# Second Daily Train — Design

**Date:** 2026-12-08
**Size:** Small change

## Intent
The game now runs two trains a day. The Train Schedule page needs a second train per day so admins can assign it alongside the first.

## Goals
- Each day has Train 1 and Train 2, each with its own Captain, First Mate, boarding time and Captain's Log.
- Only admins can edit either train, as today.
- Both trains are on the same page, and each train-day is its own card. Desktop shows a Train 1 column and a Train 2 column, with each day's two cards level. Mobile shows the full Train 1 week, then the full Train 2 week. (Revised 2026-12-08: the first version put both trains inside one day card.)
- Train 2's per-day captain lines: Donations, Capture, Kills, Donations, Donations, Above & Beyond, Alliance Rotation (set 2026-12-08; initially mirrored Train 1).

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
- **Page (`TrainSchedule.tsx`):** entries are looked up by `date + train`. A single grid is one column on mobile, and on md+ it is `md:grid-cols-2 md:grid-flow-col md:grid-rows-[repeat(8,auto)]`. Each column holds a "Train N" heading and 7 day cards in the original card style (VS-day header, TODAY badge, admin-only Edit/Set button). Filling column by column keeps each day's cards on the same row on desktop, while the DOM order gives Train 1 then Train 2 on mobile. The edit modal title includes the train.
- **Captain lines:** add `CAPTAIN_SOURCE_KEYS_TRAIN2`, set to the same keys as Train 1 for now, with a comment marking it as the place to change them later.
- **i18n:** add `schedule.train` ("Train {{n}}") to en, es, ko and pt-BR.
- **Member delete cleanup:** no change needed. Both cleanups already clear the member from every `train_schedule` row.

```
Desktop                                     Mobile
TRAIN 1                TRAIN 2              TRAIN 1
┌ VS Day 1   [Edit] ┐   ┌ VS Day 1   [Edit] ┐  [VS Day 1] … [Rest Day]
│ Alice / Bob       │   │ Carol / —         │  TRAIN 2
└───────────────────┘   └───────────────────┘  [VS Day 1] … [Rest Day]
┌ VS Day 2   [+Set] ┐   ┌ VS Day 2   [Edit] ┐
└───────────────────┘   └───────────────────┘
```

## Left to the builder
- Exact styling of the divider between the two train panels.
