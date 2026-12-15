# Sungaze — Sundance 2027 Watch-Party Explorer Design Spec

**Date:** 2026-12-14  
**Project Directory:** `/Users/geo/Documents/dev/sungaze`  
**Hosting:** GitHub Pages (pure static SPA) + GitHub Actions (nightly metadata & trailer enrichment)

---

## 1. Overview & Goals

**Sungaze** is an interactive, TV-friendly static web app for exploring and triaging the **2027 Sundance Film Festival** program (Boulder, CO — Jan 21–31, 2027) with friends.

### Primary Usage Context
- A group of friends gathers in a living room with a laptop mirrored to a TV to go through the Sundance 2027 lineup together across one or more sessions.
- Each friend holds ~10 matinee passes and wants to reserve ~2 of those tickets as **Blind Roulette** wildcard picks they know nothing about beforehand.
- After or between watch-party sessions, the group needs to save and reload their progress reliably (flat-file JSON export/import + `localStorage`) and share the resulting shortlist (compact shareable URL + copyable text list).

### Non-Goals
- No live multi-device real-time backend or user accounts.
- No ticketing checkout or personal calendar integration.
- No browser-side API keys or runtime scraping.

---

## 2. Visual Direction & Layout

### Chosen Aesthetic: Alpine Dusk Cinema
- **Palette:**
  - Deep Boulder twilight indigo background (`#0d0f16` / `#131622` elevated cards) with a subtle warm amber radial glow at the top edge.
  - Golden-hour amber primary accent (`#f0b354` / `#f4c77b`) for highlights, priority indicators, and `Must See`.
  - Soft sandstone cream primary copy (`#f5f2eb`), warm muted stone secondary text (`#b4aea3`).
  - Mint sage accent (`#6ee7b7`) for `Interested`, soft violet (`#c084fc`) for `Blind Roulette`, muted slate (`#78716c`) for `Pass`.
- **Typography:**
  - Editorial serif display titles (`Instrument Serif`, Georgia fallback) sized generously for 10-foot TV legibility (`clamp(2rem, 3.4vw, 3.25rem)`).
  - Clean sans-serif metadata & body (`Inter`, system sans fallback) with comfortable reading measure and high contrast.
- **TV-Mirrored Ergonomics:**
  - Single-screen fit on standard 16:9 laptop/TV displays (`1280×720`, `1440×900`, `1920×1080`) with zero cramped multi-column clutter.
  - Every core action is reachable by both click and single-key keyboard shortcut.

### Chosen Layout: Cinema Screening Room + Slide-Out Queue & Shortlist Drawer
1. **Minimal Top Bar:**
   - Brand mark (`✦ SUNGAZE · BOULDER ’27`), current queue position (`3 / 136`), live triage counters (`★ Must See · ✓ Interested · 🎲 Roulette`), and compact action buttons: **Queue & Filters (`Q`)**, **🎲 Blind Roulette (`R`)**, **Save / Load / Share (`S`)**.
2. **Main Screening Stage (Two-Column Widescreen Split):**
   - **Left Media Stage (~55%):** 16:9 high-res film still. When a confirmed embeddable trailer exists, a subtle gradient scrim and prominent **`▶ Watch Trailer (Space)`** button swap in a `youtube-nocookie.com` (or Vimeo) embed player inline (with `Esc` or toggle to return to still). When no confirmed trailer video exists, displays the clean film still unobstructed (no external YouTube search link). If a film has no still image, renders an Alpine Dusk typographic poster fallback.
   - **Right Editorial Dossier (~45%):**
     - Priority rank badge (`#1`), Sundance section badge(s), genre chips, runtime, country/language, and subtle `Online` / `Matinee` chips when present.
     - Editorial serif film title.
     - Concise 2–3 sentence synopsis snippet (cleaned of boilerplate notices) with an optional `"Read full synopsis"` toggle when longer text exists.
     - Structured credits block: **Director** (or **Creator / Lead Artist** fallback when `director` is blank) with **Previously:** up to 3 notable prior works (`Title (Year)`), **Starring** (top-billed cast), and direct link to the official Sundance film page.
3. **Bottom Triage & Note Dock:**
   - Large, unmistakable buttons: **`★ Must See [1]`**, **`✓ Interested [2]`**, **`✕ Pass [3]`**, plus a **1-line note input (`[N]`)** (e.g., `"Alex wants to see this — matinee"`).
   - Previous (`←`) / Next (`→`) navigation arrows and Undo (`Z`) toast when voting advances to the next film.
   - Subtle keyboard legend strip along the bottom edge (toggleable or always crisp and low-contrast).
4. **Slide-Out Queue, Filters & Shortlist Drawer (`Q`):**
   - Filter tabs: `Unreviewed`, `All`, `Shortlist (Must See + Interested + Roulette)`, `Must See`, `Interested`, `Blind Roulette`, `Pass`.
   - Facet filters: **Section**, **Genre**, **Format** (`All`, `Features`, `Episodic`, `Shorts`, `New Frontier`), **Has Trailer only**, **Matinee only** (shown when screening schedule data exists), and live text search (`title / director / cast`).
   - Sort selector: `Smart Priority` (default), `Section Tier`, `Runtime (Shortest)`, `Title (A–Z)`.
   - Scrollable prioritized list showing rank, title, section, trailer indicator, and status icon — click any film to jump straight to it on stage.
5. **🎲 Blind Roulette Modal (`R`):**
   - Draws randomly strictly from **unreviewed feature films** (`formats` includes `Feature`, not yet voted on, excluding Episodic/Shorts/New Frontier unless the user expands the pool).
   - Displays a **spoiler-free mystery card**: film title, Sundance section, runtime, country/language — deliberately hiding the still image, synopsis, cast, director credits, and trailer so the group enters the theater blind.
   - Controls: **`Lock Blind Pick`** (assigns status `roulette`, shows progress like `1 of 2 wildcards locked` without enforcing a hard cap), **`🎲 Spin Again`**, and an explicit opt-in **`Peek (Spoils)`** button if someone insists.
   - Locked `roulette` films stay visually masked in the Shortlist & exported text list (title + section + runtime only, no synopsis!) unless explicitly unmasked.
6. **Save, Load & Share Modal (`S`):**
   - **Export Progress (`.json`)**: Downloads `sungaze-2027-YYYY-MM-DD.json` containing all votes, notes, Blind Roulette picks, and current film ID.
   - **Import Progress (`.json`)**: File picker accepting a saved `.json` file, validates schema, and lets the user choose **Replace current session** or **Merge (keep newer timestamps)**.
   - **Copy Shareable Link**: Encodes compact shortlist/vote state into URL hash (`#s=...`) so friends can open the exact selections on GitHub Pages. When loading a shared URL hash, shows a non-destructive banner (`"Viewing shared shortlist — Import into your browser or Dismiss"`).
   - **Copy Text Summary**: Copies a clean, group-chat-ready summary grouped under `★ Must See`, `✓ Interested`, and `🎲 Blind Roulette (No Spoilers)` with notes and Sundance links.

---

## 3. Data Pipeline & Nightly GitHub Actions Architecture

### Repository Layout
```text
/Users/geo/Documents/dev/sungaze/
├── .github/workflows/
│   ├── nightly-enrich.yml        # Nightly cron + manual dispatch enrichment & commit
│   └── deploy-pages.yml          # Test, build & deploy static dist/ to GitHub Pages
├── data/
│   ├── program.json              # Base Sundance 2027 program lineup (142 raw entries)
│   └── enrichment-cache.json     # Cached TMDB/Wikidata/YouTube lookups across runs
├── public/
│   └── data/
│       └── films.json            # Final enriched, normalized, prioritized film list consumed by UI
├── scripts/
│   ├── enrich.ts                 # CLI entry point orchestrating the pipeline
│   └── lib/
│       ├── types.ts              # Shared Raw/Enriched film & cache types
│       ├── normalize.ts          # QA placeholder filtering, text cleanup, section/format classification
│       ├── sundance.ts           # Optional live refresh from api.sff.sundance.org with safe fallback
│       ├── tmdb.ts               # TMDB movie + person (director prior works, cast popularity, trailers)
│       ├── wikidata.ts           # Zero-key Wikidata fallback for director prior works
│       ├── youtube.ts            # Strict-scoring YouTube trailer search fallback
│       └── ranker.ts             # Deterministic Smart Festival Priority scorer (0–100)
├── src/
│   ├── types/film.ts             # Frontend TypeScript types (matching films.json + review state)
│   ├── lib/
│   │   ├── storage.ts            # localStorage persistence + schema validation
│   │   ├── sessionFile.ts        # Flat-file JSON export/import + merge/replace logic
│   │   ├── shareLink.ts          # Compact URL hash encode/decode + plain-text shortlist formatter
│   │   ├── filters.ts            # Queue filtering, searching, and sorting pure functions
│   │   └── roulette.ts           # Spoiler-free Blind Roulette candidate picker
│   ├── components/
│   │   ├── TopBar.tsx
│   │   ├── ScreeningStage.tsx
│   │   ├── MediaPlayer.tsx
│   │   ├── TriageBar.tsx
│   │   ├── QueueDrawer.tsx
│   │   ├── RouletteModal.tsx
│   │   └── SessionModal.tsx
│   ├── App.tsx
│   ├── main.tsx
│   └── styles.css                # Alpine Dusk Cinema design tokens & responsive TV layout
├── tests/                        # Vitest unit & component tests
├── docs/superpowers/specs/       # Design specification
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

### Data Normalization & QA Filtering (`scripts/lib/normalize.ts`)
Inspecting `data/program.json` revealed 142 raw entries containing 6 Sundance CMS QA placeholder records (`A Fake Show`, `Fake Premiere 1`, `the Stremmer Man`, `the testpafds`, `Fake World Comp Doc 1`, `Fake World Comp Dramatic 1`) and 14 unsectioned New Frontier/immersive works. Normalization applies deterministic rules:
1. **Drop QA placeholders**: Exclude entries matching any of:
   - Title contains `/\bfake\b/i` or `/test[a-z]{3,}/i`
   - Credits contain placeholder QA names (`/\bqa\b/i`, `Bob Showrunner`, `TMNT producer`, `Voldamort`)
   - Missing `stillImage` AND (`runtime === 0` or `shortDescription.length < 25`)
2. **Whitespace cleanup**: Collapse consecutive whitespace (`/\s+/g -> " "`) and trim in `name`, `director`, `cast`, `additionalCast`, and credit values.
3. **Creator fallback**: When `director` is empty, derive `creatorRole` and `creators[]` from `credits` in priority order: `Co-Creators`, `Creator`, `Showrunners`, `Lead Artist`, `Lead Artists`.
4. **Genre & section cleanup**: Remove `"N/A"` from `genres` and `interests`. If `sections` is empty, assign `["New Frontier"]` and classify `category` as `"new_frontier"`.
5. **Category classification** (`"feature" | "episodic" | "shorts" | "new_frontier"`):
   - `"episodic"` if sections include `"Episodic"` or formats include `"Series"`
   - `"shorts"` if sections include `"Short Film Program"` or (formats include `"Shorts"` and not `"Feature"`)
   - `"new_frontier"` if originally unsectioned
   - `"feature"` otherwise
6. **Snippet & flags**: Detect `availableOnline` from description (`"Available online for public"`). Strip mature-content and online-availability boilerplate from the display snippet while retaining `fullDescription`.

### Enrichment Cascade (`scripts/enrich.ts`)
For each normalized film, enrichment runs politely with caching (`data/enrichment-cache.json`) and per-film error isolation:
1. **Sundance Live Sync (`sundance.ts`, optional / fail-safe):** Attempts to refresh film entries (and screening/matinee flags if published) from `api.sff.sundance.org`. On HTTP failure, timeout, or schema mismatch, logs a warning and proceeds cleanly with `data/program.json`.
2. **TMDB Lookup (`tmdb.ts`, active when `TMDB_API_KEY` env var is set):**
   - Searches person endpoint for each director/creator name -> fetches `combined_credits` (filtering `job === "Director"` or `Creator`) -> extracts top 3 previous works before 2027 sorted by `vote_count * popularity`, returning `{ title, year, tmdbId }`. Also records max director popularity.
   - Searches movie/TV endpoint for the film title (2025–2027) -> verifies title similarity + director/cast match -> grabs official YouTube/Vimeo `Trailer` or `Teaser`, plus `tmdbPopularity` and `tmdbUrl`.
   - Samples up to 3 top-billed principal cast members (cached globally by person name in `enrichment-cache.json` to avoid duplicate lookups!) to compute `castProminence`.
3. **Wikidata Fallback (`wikidata.ts`, zero-key safe):**
   - For directors still missing previous works (e.g., when `TMDB_API_KEY` is absent or an indie filmmaker isn't matched on TMDB), queries Wikidata's public API (`wbsearchentities` + SPARQL/entity lookup for `P57` director credits) with polite rate limiting and caches results by director name.
4. **YouTube Trailer Search Fallback (`youtube.ts`, zero-key safe):**
   - For films still missing `trailer` (neither Sundance nor TMDB had one), queries YouTube search results page (`https://www.youtube.com/results?search_query=...`) parsing `ytInitialData` JSON.
   - Scores candidate videos strictly: requires normalized film title match AND at least one corroborating signal (director last name, `"Sundance"`, `"2027"`, `"2026"`, or top cast member) AND trailer/teaser keywords (`trailer`, `teaser`, `clip`, `official`) while rejecting spam (`reaction`, `review`, `explained`, `full movie`, `soundtrack`, `podcast`, `interview`). Only accepts candidates meeting a strict confidence threshold (`>= 70/100`), recording `trailerSource` (`"sundance" | "tmdb" | "youtube"`).
   - Nightly re-check rule: Films that already have a verified trailer from Sundance/TMDB skip YouTube re-search; films with *no* trailer are re-checked on nightly runs so newly released trailers appear automatically.

### Smart Festival Priority Score (`scripts/lib/ranker.ts`, 0–100)
Every film receives a deterministic `priorityScore` (0–100) and `priorityRank` (`1..N`):
- **Section Prestige (0–45 pts):**
  - `Premieres`: 45
  - `U.S. Dramatic Competition` / `World Cinema Dramatic Competition`: 40
  - `U.S. Documentary Competition` / `World Cinema Documentary Competition`: 36
  - `Spotlight`: 34
  - `Midnight`: 32
  - `NEXT`: 30
  - `Special Screenings` / `Family Matinee`: 24
  - `Legacy`: 20
  - `Episodic`: 14
  - `Short Film Program`: 10
  - `New Frontier`: 8
  *(Multi-section films use their highest section score + 2 pt bonus, capped at 45.)*
- **Director & Cast Pedigree (0–30 pts):**
  - Director has notable prior works / TMDB popularity (up to 16 pts).
  - Principal cast count & TMDB prominence (up to 14 pts).
- **Festival Buzz & Format Signal (0–15 pts):**
  - Feature-film format bonus (6 pts for `feature`, 0 for non-feature).
  - TMDB movie popularity / interest (up to 9 pts).
- **Watchability Readiness (0–10 pts):**
  - Embeddable trailer available (7 pts).
  - Valid still image available (3 pts).
- Tie-breakers: Feature category first, then alphabetical by normalized title for complete determinism.

### Enriched Output Schema (`public/data/films.json`)
```ts
export interface EnrichedProgram {
  generatedAt: string;
  festival: "Sundance 2027";
  sourceStats: {
    rawCount: number;
    filteredCount: number;
    withTrailer: number;
    withDirectorHistory: number;
    tmdbEnabled: boolean;
  };
  films: EnrichedFilm[];
}

export interface EnrichedFilm {
  id: string;
  name: string;
  url: string;
  sections: string[];
  category: "feature" | "episodic" | "shorts" | "new_frontier";
  formats: string[];
  genres: string[];
  interests: string[];
  accessibility: string[];
  runtime: number;
  country: string;
  language: string;
  year: string;
  availableOnline: boolean;
  hasMatinee?: boolean;
  screenings?: string[];
  creatorRole: "Director" | "Creator" | "Lead Artist";
  directors: DirectorProfile[];
  cast: string[];
  additionalCast: string[];
  shortDescription: string;
  fullDescription: string;
  stillImage: string;
  trailer: TrailerInfo | null;
  priorityScore: number;
  priorityRank: number;
  priorityBreakdown: {
    section: number;
    pedigree: number;
    buzz: number;
    readiness: number;
  };
}

export interface DirectorProfile {
  name: string;
  previousWorks: { title: string; year?: string }[];
  popularity?: number;
}

export interface TrailerInfo {
  url: string;
  embedUrl: string;
  provider: "youtube" | "vimeo" | "direct";
  title?: string;
  source: "sundance" | "tmdb" | "youtube";
}
```

### GitHub Actions Workflows
1. **`.github/workflows/nightly-enrich.yml`**:
   - Trigger: `schedule: cron: "0 9 * * *"` (2:00 AM Mountain Time nightly) + `workflow_dispatch`.
   - Steps: Checkout -> Setup Node 22 -> `npm ci` -> `npm run enrich` (with `TMDB_API_KEY: ${{ secrets.TMDB_API_KEY }}`) -> `npm test` -> if `public/data/films.json` or `data/enrichment-cache.json` changed, commit & push to `main` (which triggers GitHub Pages redeploy).
2. **`.github/workflows/deploy-pages.yml`**:
   - Trigger: Push to `main` + `workflow_dispatch`.
   - Steps: Checkout -> Setup Node 22 -> `npm ci` -> `npm test` -> `npm run build` (using dynamic `VITE_BASE_PATH` derived from repo name for GitHub Pages subpath safety!) -> `actions/upload-pages-artifact` -> `actions/deploy-pages`.

---

## 4. Client State, Persistence & Portability

### Review State Model
```ts
export type ReviewStatus = "must_see" | "interested" | "pass" | "roulette";

export interface FilmReview {
  status: ReviewStatus;
  note?: string;
  updatedAt: string; // ISO-8601
}

export interface SessionSnapshot {
  version: 1;
  exportedAt: string;
  currentFilmId: string | null;
  reviews: Record<string, FilmReview>;
}
```
- **`localStorage` key:** `sungaze:sundance-2027:v1`. Auto-saved on every vote, note edit, roulette lock, or cursor change.
- **Flat-File JSON Export/Import (`src/lib/sessionFile.ts`):**
  - Export produces formatted JSON (`sungaze-2027-YYYY-MM-DD.json`).
  - Import validates `version === 1`, ensures `reviews` entries have valid `status` enum values and string `note`, drops unknown film IDs (reporting count if any), and supports both **Replace** and **Merge** (preferring the review with the newer `updatedAt` timestamp).
- **Compact Share URL (`src/lib/shareLink.ts`):**
  - Encodes reviews into URL-safe base64 payload under `#s=<payload>`.
  - Keeps URLs compact by encoding film IDs and status codes (`m`/`i`/`p`/`r`) plus notes; warns gently and suggests `.json` export if encoded URL exceeds 3,500 chars.
- **Undo Stack:** In-memory undo history (last 20 triage actions) triggered by `Z` or Undo button in the feedback toast.

---

## 5. Error Handling & Edge Cases

- **Network / API failures in nightly script:** Every remote call uses `AbortSignal.timeout(10_000)` and per-item `try/catch`. Partial failures retain cached values and never corrupt `public/data/films.json`.
- **Missing API key:** Pipeline runs cleanly in zero-key mode using Sundance + Wikidata + YouTube fallback, setting `sourceStats.tmdbEnabled: false`.
- **Keyboard focus safety:** Global shortcuts (`1`, `2`, `3`, `Space`, `←`, `→`, `N`, `Q`, `R`, `Z`, `Esc`) are suppressed whenever `document.activeElement` is an `<input>`, `<textarea>`, or `<select>` (except `Esc` to blur/close).
- **Missing stills & trailers:** Still `onError` seamlessly swaps to the Alpine Dusk typographic fallback card; YouTube embeds use `https://www.youtube-nocookie.com/embed/<id>?rel=0` and provide a direct `"Open on YouTube ↗"` escape hatch in case an uploader disables embedding.
- **GitHub Pages base path:** `vite.config.ts` reads `VITE_BASE_PATH` (default `./` for universal relative asset loading) so both local `vite preview` and `https://<user>.github.io/<repo>/` work with zero broken asset/data fetches.

---

## 6. Testing Strategy

Automated tests run via **Vitest** (`npm test`) and execute in CI before every GitHub Pages deploy:
1. **`tests/normalize.test.ts`**: Verifies all 6 Sundance CMS QA entries are excluded, real entries (including lowercase titles like `bags` and unsectioned works like `Artou`) are kept, whitespace is collapsed, `"N/A"` genres are stripped, and creator fallbacks work.
2. **`tests/ranker.test.ts`**: Verifies Premieres & Competitions outrank Episodic/Shorts/New Frontier, pedigree/buzz/trailer signals boost score deterministically, and scores remain bounded `0..100`.
3. **`tests/enrichment.test.ts`**: Uses mocked `fetch` to verify TMDB director credit resolution, strict YouTube trailer scoring (accepting genuine Sundance trailers while rejecting reactions/reviews/wrong movies), and graceful fallback when TMDB fails or key is omitted.
4. **`tests/sessionFile.test.ts`**: Verifies JSON export/import round-trips, schema validation error handling, Replace vs Merge (newer timestamp wins), and unknown film ID handling.
5. **`tests/shareLink.test.ts`**: Verifies URL hash encode/decode round-trips and Spoiler-Free Blind Roulette formatting in text export (verifying synopsis is omitted for `roulette` picks!).
6. **`tests/roulette.test.ts`**: Verifies Blind Roulette strictly excludes already-reviewed films and non-feature categories by default, handles empty pools gracefully, and never repeats the immediately shown candidate when alternatives exist.
7. **`tests/filters.test.ts`**: Verifies status/section/genre/format/trailer/search filtering and sort modes.

---

## 7. Setup & Nightly Secret Instructions (README)

The repository will include a concise `README.md` explaining:
- Local dev (`npm install`, `npm run enrich`, `npm run dev`, `npm test`).
- How to enable GitHub Pages (`Settings → Pages → Source: GitHub Actions`).
- How to add the optional free `TMDB_API_KEY` secret (`Settings → Secrets and variables → Actions`) for richer director filmographies and cast prominence.
