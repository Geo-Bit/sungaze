# Sungaze Mobile UI Redesign Specification

**Date:** 2027-01-01  
**Scope:** Full mobile responsive redesign (`<= 767px` phone + `<= 1024px` tablet) for Sungaze (Sundance 2027 Explorer & Schedule Planner), while preserving the desktop/TV watch-party layout and keyboard shortcuts unchanged.

## Problem Summary

Previously, CSS breakpoints stopped at `1024px`. On a phone viewport (`375–430px` wide):
- The sticky `.topbar` wrapped into 3–4 rows (~150–200px).
- The sticky `.triage-dock` wrapped `←`, 3 wide `nowrap` vote buttons with `.kbd-hint` badges, the note input (`min-width: 210px`), `→`, and the 10-item `.kbd-legend` into 5–7 rows (~230–300px — roughly 1/3 of the screen).
- Combined sticky chrome left a narrow middle slot for film stills, titles, synopses, credits, and showtimes.
- `.planner-controls` stacked 3 dense rows before the calendar, and the multi-column horizontal time-grid required tedious panning on narrow screens.

## Design Goals

1. **Reclaim vertical screen real estate:** Cut sticky TopBar height to ~52px (single row) and sticky Bottom Triage Dock height to ~60px + `env(safe-area-inset-bottom)` (single row).
2. **Eliminate desktop clutter on touch screens:** Hide `.kbd-hint` chips and `.kbd-legend` on mobile (`<= 767px`) and coarse-pointer touch devices.
3. **Intuitive mobile triage & navigation:**
   - Single-row bottom dock with stacked icon + short label buttons (`★ Must See`, `✓ Interested`, `✕ Pass`) plus an expandable `✎ Note` toggle button (with a dot indicator when a note exists).
   - Touch horizontal swipe left/right on the film stage to browse Next/Previous films, paired with a compact non-sticky mobile queue bar (`‹ Prev` · `1 / N` · `Next ›`) at the top of the film card.
   - Smooth scroll-to-top when advancing films on mobile so the next film's still and title are always immediately in view.
4. **Native-feeling mobile drawers, modals & inputs:**
   - `QueueDrawer` fills the phone width with horizontally scrollable single-row status tabs.
   - `RouletteModal` and `SessionModal` present as bottom sheets on phones.
   - Form controls use `16px` font size on mobile to prevent iOS Safari focus auto-zoom, with `viewport-fit=cover` and safe-area insets.
5. **Mobile-first Schedule Planner:**
   - Collapsible `PlannerControls` summary bar (`⚙ Filters` toggle + quick `.ics` export) so the schedule is visible immediately on load.
   - Mobile Day Agenda view with scrollable day selector tabs (`All`, `Mon 25`, ...) and an optional `Agenda / Grid` toggle, reusing the existing Slot Inspector for pinning, swapping showings, and removing films.

## Component Changes

- `index.html`: Add `viewport-fit=cover` and `<meta name="theme-color" content="#0c0e15" />`.
- `src/components/TopBar.tsx`: Keep desktop buttons intact; on mobile (`<= 767px`) collapse to a single bar (compact brand, Screening/Planner switcher, quick Queue trigger, and `⋯` overflow popover for counts, Matinee Pass toggle, Blind Roulette, and Save/Share).
- `src/components/TriageBar.tsx`: Structured icon + label spans on vote buttons, mobile `✎ Note` toggle button with active/has-note indicator, expandable mobile note drawer with `Done` action, and safe-area-aware bottom dock.
- `src/App.tsx`: Add touch horizontal swipe navigation on the Screening Room stage, compact non-sticky mobile queue navigation strip (`‹` / `1 / N` / `›` + active filter pill), and scroll-to-top on film change for mobile viewports.
- `src/components/ScreeningStage.tsx` & `src/components/MediaPlayer.tsx`: Display saved note preview pill in dossier if present; tighten mobile spacing, horizontal-scroll cast carousel, and compact media action strip.
- `src/components/PlannerControls.tsx`: Add compact mobile summary/toggle header bar (`mobileExpanded` state) hiding the full 3-row constraints panel behind a 1-tap toggle on phones.
- `src/components/ScheduleCalendar.tsx`: Add mobile Day Agenda view with day tabs + `Agenda / Grid` toggle (hidden on desktop `> 767px`).
- `src/styles.css`: Comprehensive `@media (max-width: 767px)` and touch styles without altering desktop (`> 767px`) layout.

## Verification

- Existing 44 unit/integration tests continue passing unchanged.
- Add focused tests covering mobile TopBar overflow menu, TriageBar expandable note toggle, swipe navigation, PlannerControls mobile toggle, and ScheduleCalendar mobile Agenda/Grid view.
- Run `npm test` and `npm run build`, visually inspect rendered phone viewport (`390×844`) if available, commit, push to `main`, and verify GitHub Pages deployment.
