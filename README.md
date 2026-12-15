# ✦ Sungaze — Sundance 2027 Explorer

An **Alpine Dusk Cinema** static web app for exploring, watching trailers, and triaging the **2027 Sundance Film Festival** lineup (Boulder, CO · Jan 21–31, 2027) on a TV or laptop with friends.

## Features

- **TV-Friendly Screening Room**: One film on stage at a time with widescreen stills, inline YouTube/Vimeo trailer playback (`youtube-nocookie.com`), concise synopsis snippets, director previous works, cast, and official Sundance links.
- **Smart Festival Priority Ranking**: Surfaces Premieres and major Competitions first, boosted by director/cast pedigree, buzz, and trailer readiness — while keeping Episodic, Shorts, and New Frontier filterable below.
- **Couch-Ready Keyboard Flow**:
  - `1` / `2` / `3` — Flag **★ Must See**, **✓ Interested**, or **✕ Pass** and advance
  - `←` / `→` (or `K` / `J`) — Browse previous / next film
  - `Space` — Toggle inline trailer player
  - `N` — Focus 1-line note field
  - `Q` — Open Queue, Filters & Shortlist drawer
  - `R` — Open **🎲 Blind Roulette** (spoiler-free wildcard picker from unreviewed features)
  - `S` — Open **Save / Load / Share** modal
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
