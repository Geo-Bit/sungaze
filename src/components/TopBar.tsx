import React, { useEffect, useState } from "react";

export interface ReviewCounts {
  mustSee: number;
  interested: number;
  roulette: number;
  pass: number;
}

export type ViewMode = "screening" | "planner";

interface TopBarProps {
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  positionIndex: number;
  totalInQueue: number;
  totalCatalog: number;
  counts: ReviewCounts;
  activeFilterLabel: string | null;
  hasAnyMatinee: boolean;
  matineeActive: boolean;
  onToggleMatinee: () => void;
  onOpenQueue: () => void;
  onOpenRoulette: () => void;
  onOpenSession: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  viewMode,
  onChangeViewMode,
  positionIndex,
  totalInQueue,
  totalCatalog,
  counts,
  activeFilterLabel,
  hasAnyMatinee,
  matineeActive,
  onToggleMatinee,
  onOpenQueue,
  onOpenRoulette,
  onOpenSession,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [viewMode]);

  const positionText =
    totalInQueue > 0 ? `${positionIndex + 1} / ${totalInQueue}` : `0 / ${totalCatalog}`;
  const shortlistCount = counts.mustSee + counts.interested + counts.roulette;

  return (
    <>
      {mobileMenuOpen && (
        <div
          className="mobile-menu-backdrop"
          aria-hidden="true"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <header className="topbar">
        <div className="topbar-brand-group">
          <div className="brand-mark">
            <span>✦ SUNGAZE</span>
            <span className="brand-sub">BOULDER ’27</span>
          </div>

          <div className="mode-switcher" role="tablist" aria-label="App view mode">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "screening"}
              className={`mode-tab${viewMode === "screening" ? " active" : ""}`}
              onClick={() => onChangeViewMode("screening")}
            >
              <span aria-hidden="true">🎬</span>{" "}
              <span className="mode-tab-label">Screening</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "planner"}
              className={`mode-tab${viewMode === "planner" ? " active" : ""}`}
              onClick={() => onChangeViewMode("planner")}
            >
              <span aria-hidden="true">📅</span>{" "}
              <span className="mode-tab-label">Planner</span>
              {shortlistCount > 0 ? ` (${shortlistCount})` : ""}{" "}
              <span className="kbd-hint">P</span>
            </button>
          </div>

          {viewMode === "screening" && (
            <>
              <span className="queue-counter desktop-only-meta" aria-label="Queue position">
                {positionText}
              </span>
              {activeFilterLabel && (
                <span className="filter-tag desktop-only-meta">{activeFilterLabel}</span>
              )}
            </>
          )}
        </div>

        {/* Compact mobile action triggers (hidden on desktop) */}
        <div className="mobile-topbar-actions">
          {viewMode === "screening" && (
            <button
              type="button"
              className={`mobile-icon-btn${activeFilterLabel ? " has-indicator" : ""}`}
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenQueue();
              }}
              aria-label="Queue"
              title="Queue & Filters"
            >
              ☰
              {activeFilterLabel && <span className="indicator-dot" aria-hidden="true" />}
            </button>
          )}
          <button
            type="button"
            className={`mobile-icon-btn${mobileMenuOpen ? " active" : ""}${
              matineeActive ? " has-indicator" : ""
            }`}
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="More options"
            aria-expanded={mobileMenuOpen}
            title="More options"
          >
            {mobileMenuOpen ? "✕" : "⋯"}
            {matineeActive && !mobileMenuOpen && (
              <span className="indicator-dot mint" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className={`topbar-right${mobileMenuOpen ? " mobile-open" : ""}`}>
          <div className="stat-pills" aria-label="Selection counts">
            <span className="stat-pill must" title="Must See picks">
              ★ {counts.mustSee}
            </span>
            <span className="stat-pill yes" title="Interested picks">
              ✓ {counts.interested}
            </span>
            <span className="stat-pill roulette" title="Blind Roulette wildcards">
              🎲 {counts.roulette}
            </span>
          </div>

          {viewMode === "screening" && hasAnyMatinee && (
            <button
              type="button"
              className={`nav-btn accent-mint${matineeActive ? " active" : ""}`}
              aria-pressed={matineeActive}
              onClick={() => {
                onToggleMatinee();
                setMobileMenuOpen(false);
              }}
              title="Filter to Sundance 2027 Matinee Pass screenings (Jan 25–29, before 5 PM MT)"
            >
              ☀ Matinee Pass <span className="kbd-hint">M</span>
            </button>
          )}

          <button
            type="button"
            className="nav-btn accent-violet"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenRoulette();
            }}
          >
            🎲 Blind Roulette <span className="kbd-hint">R</span>
          </button>

          {viewMode === "screening" && (
            <button
              type="button"
              className="nav-btn"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenQueue();
              }}
            >
              ☰ Queue &amp; Filters <span className="kbd-hint">Q</span>
            </button>
          )}

          <button
            type="button"
            className="nav-btn accent-amber"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenSession();
            }}
          >
            ⇅ Save / Share <span className="kbd-hint">S</span>
          </button>
        </div>
      </header>
    </>
  );
};
