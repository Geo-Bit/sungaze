import React from "react";

export interface ReviewCounts {
  mustSee: number;
  interested: number;
  roulette: number;
  pass: number;
}

interface TopBarProps {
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
  const positionText =
    totalInQueue > 0 ? `${positionIndex + 1} / ${totalInQueue}` : `0 / ${totalCatalog}`;

  return (
    <header className="topbar">
      <div className="topbar-brand-group">
        <div className="brand-mark">
          <span>✦ SUNGAZE</span>
          <span className="brand-sub">BOULDER ’27</span>
        </div>
        <span className="queue-counter" aria-label="Queue position">
          {positionText}
        </span>
        {activeFilterLabel && (
          <span className="filter-tag">{activeFilterLabel}</span>
        )}
      </div>

      <div className="topbar-right">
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

        {hasAnyMatinee && (
          <button
            type="button"
            className={`nav-btn accent-mint${matineeActive ? " active" : ""}`}
            aria-pressed={matineeActive}
            onClick={onToggleMatinee}
            title="Filter to Sundance 2027 Matinee Pass screenings (Jan 25–29, before 5 PM MT)"
          >
            ☀ Matinee Pass <span className="kbd-hint">M</span>
          </button>
        )}

        <button
          type="button"
          className="nav-btn accent-violet"
          onClick={onOpenRoulette}
        >
          🎲 Blind Roulette <span className="kbd-hint">R</span>
        </button>

        <button type="button" className="nav-btn" onClick={onOpenQueue}>
          ☰ Queue &amp; Filters <span className="kbd-hint">Q</span>
        </button>

        <button
          type="button"
          className="nav-btn accent-amber"
          onClick={onOpenSession}
        >
          ⇅ Save / Share <span className="kbd-hint">S</span>
        </button>
      </div>
    </header>
  );
};
