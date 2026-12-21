# ✦ Sungaze — Sundance 2027 Explorer

An **Alpine Dusk Cinema** static web app for exploring, watching trailers, and triaging the **2027 Sundance Film Festival** lineup (Boulder, CO · Jan 21–31, 2027) on a TV or laptop with friends.

## Features

- **TV-Friendly Screening Room**: One film on stage at a time with clean, unobstructed widescreen stills, inline YouTube/Vimeo playback (`youtube-nocookie.com`) tucked into a media strip below the still, concise synopsis snippets, director previous works, and official Sundance links.
- **Rich Pre-Trailer Media & Context**:
  - **Director's Vibe Check**: When a 2027 world premiere doesn't have an official trailer yet, plays a clearly badged trailer from the director's notable previous work to preview their tone and visual style.
  - **Sundance "Meet the Artist 2027"**: Automatically detects and embeds official Sundance Institute filmmaker intro videos.
  - **Cast Portrait Strip + "Known For"**: Circular actor headshots with a recognizable credit (via TMDB when configured, or batched Wikipedia/Wikidata zero-key fallback).
  - **Multi-Still Switcher & Behind the Camera**: Cycles through multiple stills when available and highlights Studios, Executive Producers, Cinematographers, Composers, and Writers from the festival credits.
- **Interactive Schedule Planner (`P`)**: Turns your ★ Must See, 🎲 Blind Roulette, and ✓ Interested picks into an optimal conflict-free Boulder calendar using a Branch-and-Bound solver. Toggle attending festival days (`Jan 21–31`), set daily availability windows (e.g., `11:00 AM – 4:00 PM MT`) with optional per-day overrides, choose `Finish by end` vs `Start before end`, configure transit/Q&A buffer & ticket caps (e.g. `10` Matinee tickets), click any block to Pin/Swap/Remove showings, inspect conflict reasons in the Unscheduled sidebar, and export directly to **`.ics` (Apple/Google Calendar)** or text.
- **Smart Festival Priority Ranking**: Surfaces Premieres and major Competitions first, boosted by director/cast pedigree, buzz, and media readiness — while keeping Episodic, Shorts, and New Frontier filterable below.
- **Couch-Ready Keyboard Flow**:
  - `1` / `2` / `3` — Flag **★ Must See**, **✓ Interested**, or **✕ Pass** and advance
  - `←` / `→` (or `K` / `J`) — Browse previous / next film
  - `Space` — Toggle inline trailer / clip player
  - `N` — Focus 1-line note field
  - `M` — Toggle **☀ Matinee Pass** filter (Jan 25–29, before 5 PM MT)
  - `P` — Switch between **Screening Room** and **📅 Schedule Planner**
  - `Q` — Open Queue, Scheduling & Filters drawer (filter by Time of Day, Festival Day, Section, Genre, Format, or Online)
  - `R` — Open **🎲 Blind Roulette** (spoiler-free wildcard picker, with optional Matinee Pass filter)
  - `S` — Open **Save / Load / Share** modal (includes `.json` persistence for votes + planner pins & availability)
  - `Z` — Undo last vote
- **Multi-Session Persistence & Portability**:
  - Auto-saves in `localStorage`.
  - **Flat-File `.json` Export & Import** (with **Merge** or **Replace**) to pick up where you left off across multiple nights or laptops.
  - **Shareable URL Hash** & **Spoiler-Free Group-Chat Text Summary**.
- **Automated Nightly Enrichment**: GitHub Actions refreshes trailers, director previous works, and metadata every night at 2:00 AM MT and automatically redeploys GitHub Pages.

## Local Development

```bash
npm install
npm run dev       # Start local Vite dev server
npm test          # Run Vitest unit & UI integration tests
npm run build     # Type-check & build static dist/
npm run enrich    # Refresh public/data/films.json (uses TMDB_API_KEY if set, otherwise Wikidata + YouTube)
```

## Deploying to GitHub Pages

1. Push this repository to GitHub (`main` branch).
2. Open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. *(Optional, recommended)* Add a free [TMDB API key](https://www.themoviedb.org/settings/api) under **Settings → Secrets and variables → Actions** as `TMDB_API_KEY` for richer director filmographies, cast popularity, and official TMDB trailers. Without it, the nightly job still runs automatically using Sundance + Wikidata + YouTube.
4. Trigger **Actions → Nightly Sundance 2027 Enrichment → Run workflow** anytime for an on-demand refresh.
