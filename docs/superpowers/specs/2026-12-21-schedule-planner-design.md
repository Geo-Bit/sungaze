# Sungaze — Interactive Schedule Planner Design Spec

**Date:** 2026-12-21  
**Project Directory:** `/Users/geo/Documents/dev/sungaze`  
**Hosting:** GitHub Pages (pure static SPA, zero backend)

---

## 1. Overview & Goals

After reviewing the Sundance 2027 lineup in the Screening Room and flagging films as **★ Must See**, **🎲 Blind Roulette**, **✓ Interested**, or **✕ Pass**, users need a visual, constraint-aware **Schedule Planner** to turn those picks into a conflict-free Boulder festival itinerary.

### Core User Workflow
1. Switch from **Screening Room** to **📅 Planner (`P`)** in the TopBar.
2. Select attending days (`Jan 21–31`) and default daily availability window (e.g., `11:00 AM – 4:00 PM MT`), with optional per-day time overrides and one-click presets (`☀ Matinee Pass Jan 25–29 · 10 tix`, `Workday 11 AM–4 PM`, `All Days`).
3. Configure finish-by vs starts-before boundary mode (default: **must finish by end time**), back-to-back transit/Q&A buffer (default **30 min**), optional **Max Tickets** cap (e.g., `10`), and optional **Max/Day** cap.
4. Sungaze automatically computes the **provably optimal** conflict-free schedule prioritizing `Pinned > ★ Must See > 🎲 Blind Roulette > ✓ Interested > Festival Priority Rank`.
5. Refine interactively on the multi-day hourly time-grid: click any screening to **Pin/Lock**, **Swap to an alternate showing**, **Inspect in Screening Room**, or **Remove** (auto-refilling the freed gap), or use the **Unscheduled & Conflicts** sidebar to see *why* a film didn't fit and 1-click **"Pin & Swap In"**.
6. Persist planner configuration & pins automatically in `localStorage` and inside `.json` Save/Load session files, copy a clean text itinerary, or download an **`.ics` calendar file** (with Boulder `America/Denver` timezone and spoiler-free Blind Roulette titles) for Apple/Google Calendar.

---

## 2. Architecture & Data Contracts

### New & Extended Types (`src/types/film.ts`)
```ts
export type TimeBoundaryMode = "finish_by" | "start_before";

export interface DayTimeWindow {
  startMin: number; // minutes from midnight MT (0..1440)
  endMin: number;
}

export interface PlannerConfig {
  selectedDays: string[];                      // ISO dates e.g. "2027-01-25"
  defaultWindow: DayTimeWindow;                // e.g. 480..1380 (8 AM - 11 PM)
  dayOverrides: Record<string, DayTimeWindow>; // optional per-day overrides
  timeMode: TimeBoundaryMode;                  // "finish_by" | "start_before"
  bufferMinutes: number;                       // default 30
  matineePassOnly: boolean;                    // require slot.isMatineePass
  maxTotalTickets: number | null;              // optional total screening budget
  maxPerDay: number | null;                    // optional daily cap
  includeInterested: boolean;                  // default true
  includeRoulette: boolean;                    // default true
  pinnedSlots: Record<string, string>;         // filmId -> slotId
  excludedFilmIds: string[];                   // shortlisted films removed from schedule
}
```
`SessionSnapshot` gains an optional `planner?: PlannerConfig` field while preserving `version: 1` backwards compatibility with existing `.json` exports.

### Core Modules
1. **`src/lib/scheduler.ts`** (pure, deterministic):
   - `parseTimeLabelToMinutes(timeLabel: string, fallbackHour?: number): number`
   - `formatMinutesToTime(minutes: number): string`
   - `makeSlotId(filmId: string, slot: ScreeningSlot): string`
   - `createDefaultPlannerConfig(availableDays: string[], matineePreset?: boolean): PlannerConfig`
   - `normalizePlannerConfig(raw: unknown, availableDays: string[], validFilmIds?: Set<string>): PlannerConfig`
   - `optimizeSchedule(films: EnrichedFilm[], reviews: Record<string, FilmReview>, config: PlannerConfig): ScheduleResult`
   - **Exact Branch-and-Bound Solver:**
     - Places all valid pinned slots first (detecting and flagging any user-created pin-vs-pin overlap as `pinnedConflict: true`).
     - Filters remaining shortlisted films (`must_see`, `roulette`, `interested`) to eligible slots matching `selectedDays`, day window (`startMin >= win.startMin` and `endMin <= win.endMin` for `finish_by` or `startMin < win.endMin` for `start_before`), `matineePassOnly`, and non-overlapping against pins (with `bufferMinutes` between consecutive screenings on the same day).
     - Lexicographic priority weights (`must_see`: `100_000`, `roulette`: `50_000`, `interested`: `1_000`, plus `500 - priorityRank`) ensure a Must See never loses to Interested films.
     - Orders variables by `(tier weight desc, eligible slot count asc)` and slots by least-constraining conflicts, pruning via exact remaining upper-bound weight (capped at `25_000` nodes with greedy fill polish fallback so runtime stays under 15 ms even on 80-film shortlists).
   - **Explainable Unscheduled Diagnostics:** Classifies every unscheduled shortlisted film as `"excluded" | "no_screenings" | "outside_constraints" | "ticket_limit" | "conflict"`, listing exact conflicting scheduled film names and eligible alternate slots for 1-click swap-in.

2. **`src/lib/icsExport.ts`** (pure):
   - `generateScheduleIcs(scheduled: ScheduledItem[], reviews: Record<string, FilmReview>): string`
   - `formatItineraryText(scheduled: ScheduledItem[], reviews: Record<string, FilmReview>): string`
   - Emits valid RFC 5545 `VCALENDAR` with `VTIMEZONE` for `America/Denver` (`MST`, `-0700` in Jan 2027), venue `LOCATION`, Sundance `URL`, and strictly spoiler-free descriptions for `roulette` picks.

3. **UI Components (`src/components/`)**:
   - `SchedulePlanner.tsx`: Full-viewport planner container coordinating controls, calendar grid, slot inspector popover, and unscheduled sidebar.
   - `PlannerControls.tsx`: Presets bar (`☀ Matinee Pass 10 tix`, `11 AM – 4 PM`, `All Days`), day toggle pills with per-day override popover, default time window, `finish_by` / `start_before` toggle, buffer, ticket caps, toggles, and `.ics` / text export actions.
   - `ScheduleCalendar.tsx`: Multi-day hourly time-grid (dynamic hour span, inactive window shading for per-day overrides, proportional color-coded blocks, optional `"Show Alternates"` ghost slots, and click-to-inspect popover for Pin / Switch Showing / Open in Screening Room / Remove).
   - `ScheduleSidebar.tsx`: Coverage metrics (`Must Sees`, `Roulette`, `Interested`, `Tickets`) and explainable Unscheduled / Conflicts list with 1-click `"Pin & Swap In"` and `"Restore"`.

---

## 3. Error Handling & Edge Cases

- **No shortlisted films yet:** Friendly empty state explaining how to flag Must See / Interested picks in Screening Room, with a 1-click return button.
- **Zero attending days selected or invalid time window (`end <= start`):** Clear inline prompt without crashing; solver returns empty schedule with `"outside_constraints"` diagnostics.
- **Pinned slot becomes invalid when user narrows window/days:** Automatically unpins gracefully or surfaces in Unscheduled as `"outside_constraints"` while never crashing the solver.
- **User pins two overlapping screenings:** Both remain visible on the grid with a red conflict border and warning badge so the user can swap or unpin one.
- **Blind Roulette spoiler safety:** Roulette blocks on the calendar, inspector popover, text itinerary, and `.ics` calendar export never reveal synopsis, director, or cast.
- **Keyboard shortcuts:** `P` switches between Screening Room and Planner (suppressed while typing in inputs); Screening Room vote hotkeys (`1/2/3/Space/←/→`) stay disabled while in Planner mode so there are zero accidental votes.
