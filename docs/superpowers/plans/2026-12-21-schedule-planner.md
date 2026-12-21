# Sungaze Interactive Schedule Planner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an interactive, full-viewport **Schedule Planner** mode (`📅 Planner [P]`) to Sungaze with an exact Branch-and-Bound festival schedule optimizer, per-day time availability overrides, Pin/Swap/Remove slot controls, explainable unscheduled diagnostics, `.ics` calendar export, and `.json` session persistence.

**Architecture:** Pure TypeScript optimization & export engines (`src/lib/scheduler.ts`, `src/lib/icsExport.ts`) decoupled from React UI components (`PlannerControls`, `ScheduleCalendar`, `ScheduleSidebar`, `SchedulePlanner`), wired cleanly into `App.tsx` via a `viewMode: "screening" | "planner"` switch in `TopBar.tsx` and persisted under optional `SessionSnapshot.planner`.

**Tech Stack:** React 19, TypeScript 5, Vite 6, Vitest 3, React Testing Library, GitHub Pages.

## Global Constraints

- Repository root: `/Users/geo/Documents/dev/sungaze`
- Pure static SPA on GitHub Pages — zero runtime backend or API calls.
- Alpine Dusk Cinema palette (`#0c0e15`, `#f0b354` amber for Must See, `#c084fc` violet for Blind Roulette, `#6ee7b7` mint for Interested, `Instrument Serif` display titles).
- Blind Roulette picks remain strictly spoiler-free across calendar blocks, slot inspector, text itinerary, and `.ics` export.
- Backwards-compatible `SessionSnapshot` (`version: 1`) so existing exported `.json` files import cleanly without `planner`.

---

### Task 1: Types, Persistence, Branch-and-Bound Scheduler & ICS Export

**Files:**
- Modify: `src/types/film.ts`
- Modify: `src/lib/storage.ts`
- Modify: `src/lib/sessionFile.ts`
- Create: `src/lib/scheduler.ts`
- Create: `src/lib/icsExport.ts`
- Test: `tests/scheduler.test.ts`
- Test: `tests/icsExport.test.ts`
- Modify: `tests/sessionFile.test.ts`

- [ ] **Step 1:** Extend `src/types/film.ts` with `TimeBoundaryMode`, `DayTimeWindow`, `PlannerConfig`, and `SessionSnapshot.planner?: PlannerConfig`.
- [ ] **Step 2:** Write failing tests in `tests/scheduler.test.ts` and `tests/icsExport.test.ts` covering:
  - `parseTimeLabelToMinutes` and `formatMinutesToTime`
  - Must See always prioritized over Interested (including globally optimal swap where moving Must See A to Tuesday unlocks Must See B on Monday!)
  - `finish_by` vs `start_before` boundary modes & `bufferMinutes` back-to-back enforcement
  - Per-day time overrides overriding `defaultWindow` for a single day
  - `maxTotalTickets` and `maxPerDay` caps
  - Pinned slots respected + `excludedFilmIds` skipped and reported as `"excluded"`
  - Accurate unscheduled reasons (`"outside_constraints"`, `"conflict"` with conflicting film titles, `"ticket_limit"`, `"no_screenings"`)
  - `.ics` RFC 5545 output with `TZID=America/Denver`, venue `LOCATION`, and spoiler-free Blind Roulette events
- [ ] **Step 3:** Implement `src/lib/scheduler.ts`, `src/lib/icsExport.ts`, and update `src/lib/storage.ts` & `src/lib/sessionFile.ts` to persist/validate `planner`.
- [ ] **Step 4:** Run `npx vitest run` and `npx tsc --noEmit`; verify all tests pass, then commit.

---

### Task 2: Schedule Planner UI Components, App Wiring & Integration Tests

**Files:**
- Create: `src/components/PlannerControls.tsx`
- Create: `src/components/ScheduleCalendar.tsx`
- Create: `src/components/ScheduleSidebar.tsx`
- Create: `src/components/SchedulePlanner.tsx`
- Modify: `src/components/TopBar.tsx`
- Modify: `src/components/SessionModal.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Modify: `tests/app.test.tsx`

- [ ] **Step 1:** Build `PlannerControls.tsx` (presets, day toggles + per-day override popover, default start/end time, `finish_by`/`start_before`, buffer, ticket caps, toggles, `.ics` & copy itinerary buttons).
- [ ] **Step 2:** Build `ScheduleCalendar.tsx` (multi-day hourly time-grid, inactive per-day shading, proportional blocks, optional alternate showing ghosts, and click-to-inspect popover with Pin / Switch Showing / View Film / Remove).
- [ ] **Step 3:** Build `ScheduleSidebar.tsx` (coverage scorecard + Unscheduled & Conflicts diagnostics with 1-click Pin & Swap In and Restore).
- [ ] **Step 4:** Build `SchedulePlanner.tsx` and wire mode toggle (`Screening Room` ↔ `📅 Planner [P]`) into `TopBar.tsx`, `SessionModal.tsx`, `App.tsx`, and `styles.css`.
- [ ] **Step 5:** Add React integration tests in `tests/app.test.tsx` covering switching to Planner mode, viewing optimal scheduled Must See / Interested blocks, toggling day/time constraints, pinning/swapping/removing a showing, and verifying Blind Roulette stays spoiler-free in Planner.
- [ ] **Step 6:** Run `npm test && npm run build`, then commit.

---

### Task 3: README Update, Live Verification & Production Deploy

**Files:**
- Modify: `README.md`

- [ ] **Step 1:** Document the Schedule Planner (`P`), presets, per-day availability overrides, Pin/Swap, and `.ics` calendar export in `README.md`.
- [ ] **Step 2:** Push to `origin/main`, watch `Deploy Sungaze to GitHub Pages` complete, and verify the live site at `https://georgetipton.com/sungaze/` in the Browser canvas.
