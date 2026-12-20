import React from "react";
import type { EnrichedFilm, FilmReview } from "../types/film.ts";
import type {
  FilterFacets,
  FilterState,
  ScheduleFilter,
  SortMode,
  StatusFilter,
} from "../lib/filters.ts";

interface QueueDrawerProps {
  open: boolean;
  films: EnrichedFilm[];
  allCount: number;
  reviews: Record<string, FilmReview>;
  currentFilmId: string | null;
  filters: FilterState;
  facets: FilterFacets;
  onChangeFilters: (next: FilterState) => void;
  onResetFilters: () => void;
  onSelectFilm: (filmId: string) => void;
  onClose: () => void;
}

const STATUS_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "unreviewed", label: "Unreviewed" },
  { value: "shortlist", label: "Shortlist" },
  { value: "must_see", label: "★ Must See" },
  { value: "interested", label: "✓ Interested" },
  { value: "roulette", label: "🎲 Roulette" },
  { value: "pass", label: "✕ Pass" },
];

const STATUS_ICON: Record<FilmReview["status"], string> = {
  must_see: "★",
  interested: "✓",
  roulette: "🎲",
  pass: "✕",
};

export const QueueDrawer: React.FC<QueueDrawerProps> = ({
  open,
  films,
  allCount,
  reviews,
  currentFilmId,
  filters,
  facets,
  onChangeFilters,
  onResetFilters,
  onSelectFilm,
  onClose,
}) => {
  if (!open) return null;

  const update = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    onChangeFilters({ ...filters, [key]: value });
  };

  return (
    <div
      className="overlay-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Queue and filters"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="panel-header">
          <div>
            <h2>Queue &amp; Shortlist</h2>
            <div style={{ fontSize: "0.82rem", color: "var(--stone)" }}>
              Showing {films.length} of {allCount} films
            </div>
          </div>
          <button
            type="button"
            className="close-btn"
            onClick={onClose}
            aria-label="Close queue drawer"
          >
            ✕
          </button>
        </div>

        <div className="drawer-controls">
          <div className="status-tabs" role="tablist" aria-label="Filter by status">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={filters.status === tab.value}
                className={`status-tab${filters.status === tab.value ? " active" : ""}`}
                onClick={() => update("status", tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            type="search"
            className="control-input"
            placeholder="Search title, director, cast, or note…"
            value={filters.search}
            onChange={(e) => update("search", e.target.value)}
            aria-label="Search films"
          />

          <div className="filter-grid">
            <select
              className="control-select"
              value={filters.section}
              onChange={(e) => update("section", e.target.value)}
              aria-label="Filter by section"
            >
              <option value="all">All Sections</option>
              {facets.sections.map((section) => (
                <option key={section} value={section}>
                  {section}
                </option>
              ))}
            </select>

            <select
              className="control-select"
              value={filters.genre}
              onChange={(e) => update("genre", e.target.value)}
              aria-label="Filter by genre"
            >
              <option value="all">All Genres</option>
              {facets.genres.map((genre) => (
                <option key={genre} value={genre}>
                  {genre}
                </option>
              ))}
            </select>

            <select
              className="control-select"
              value={filters.category}
              onChange={(e) =>
                update("category", e.target.value as FilterState["category"])
              }
              aria-label="Filter by format"
            >
              <option value="all">All Formats</option>
              <option value="feature">Feature Films</option>
              <option value="episodic">Episodic Series</option>
              <option value="shorts">Shorts</option>
              <option value="new_frontier">New Frontier</option>
            </select>

            <select
              className="control-select"
              value={filters.sort}
              onChange={(e) => update("sort", e.target.value as SortMode)}
              aria-label="Sort order"
            >
              <option value="priority">Sort: Smart Priority</option>
              <option value="section">Sort: Section Tier</option>
              <option value="runtime_asc">Sort: Shortest Runtime</option>
              <option value="title_asc">Sort: Title (A–Z)</option>
            </select>

            {(facets.hasAnyMatinee || facets.hasAnySchedule || facets.hasAnyOnline) && (
              <select
                className="control-select"
                value={filters.schedule}
                onChange={(e) =>
                  update("schedule", e.target.value as ScheduleFilter)
                }
                aria-label="Filter by schedule"
              >
                <option value="all">All Screening Times</option>
                {facets.hasAnyMatinee && (
                  <option value="matinee_pass">
                    ☀ Matinee Pass (Jan 25–29, &lt;5 PM)
                  </option>
                )}
                {facets.hasAnySchedule && (
                  <>
                    <option value="morning">Morning (Before 12 PM)</option>
                    <option value="afternoon">Afternoon (12–5 PM)</option>
                    <option value="evening">Evening (5 PM+)</option>
                  </>
                )}
                {facets.hasAnyOnline && (
                  <option value="online">Available Online</option>
                )}
              </select>
            )}

            {facets.days.length > 0 && (
              <select
                className="control-select"
                value={filters.day}
                onChange={(e) => update("day", e.target.value)}
                aria-label="Filter by festival day"
              >
                <option value="all">All Festival Days</option>
                {facets.days.map((d) => (
                  <option key={d.date} value={d.date}>
                    {d.isMatineeWindow ? `☀ ${d.label}` : d.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="checkbox-row">
            <div style={{ display: "flex", gap: "14px", flexWrap: "wrap" }}>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={filters.hasTrailerOnly}
                  onChange={(e) => update("hasTrailerOnly", e.target.checked)}
                />
                Has trailer only
              </label>
            </div>

            <button
              type="button"
              className="synopsis-toggle"
              onClick={onResetFilters}
            >
              Reset filters
            </button>
          </div>
        </div>

        <div className="drawer-list">
          {films.length === 0 ? (
            <div style={{ padding: "28px 12px", textAlign: "center", color: "var(--stone)" }}>
              No films match the current filters.
            </div>
          ) : (
            films.map((film) => {
              const rev = reviews[film.id];
              const isCurrent = film.id === currentFilmId;
              const isBlind = rev?.status === "roulette";
              return (
                <button
                  key={film.id}
                  type="button"
                  className={`queue-row${isCurrent ? " current" : ""}`}
                  onClick={() => {
                    onSelectFilm(film.id);
                    onClose();
                  }}
                >
                  <div className="queue-row-main">
                    <div className="queue-row-title">
                      <span style={{ color: "var(--stone)", marginRight: 6 }}>
                        #{film.priorityRank}
                      </span>
                      {film.name}
                    </div>
                    <div className="queue-row-meta">
                      {film.sections[0]}
                      {film.runtime > 0 ? ` · ${film.runtime}m` : ""}
                      {!isBlind && film.directors[0]
                        ? ` · ${film.directors[0].name}`
                        : ""}
                      {rev?.note ? ` · “${rev.note}”` : ""}
                    </div>
                  </div>
                  <div className="queue-row-badges">
                    {film.hasMatinee && (
                      <span
                        title="Matinee Pass eligible (Jan 25–29, <5 PM MT)"
                        style={{ color: "var(--mint)" }}
                      >
                        ☀
                      </span>
                    )}
                    {!isBlind && film.trailer && (
                      <span title="Official trailer available" style={{ color: "var(--amber-soft)" }}>
                        ▶
                      </span>
                    )}
                    {!isBlind && film.meetTheArtist && (
                      <span title="Sundance Meet the Artist video" style={{ color: "var(--sky)" }}>
                        🎬
                      </span>
                    )}
                    {rev && (
                      <span
                        title={rev.status}
                        style={{
                          color:
                            rev.status === "must_see"
                              ? "var(--amber)"
                              : rev.status === "interested"
                                ? "var(--mint)"
                                : rev.status === "roulette"
                                  ? "var(--violet)"
                                  : "var(--stone)",
                        }}
                      >
                        {STATUS_ICON[rev.status]}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
