import React, { useEffect, useMemo, useState } from "react";
import type { EnrichedFilm, FilmReview } from "../types/film.ts";
import { getRoulettePool, pickRandomFilm } from "../lib/roulette.ts";

interface RouletteModalProps {
  open: boolean;
  films: EnrichedFilm[];
  reviews: Record<string, FilmReview>;
  hasAnyMatinee: boolean;
  defaultMatineeOnly: boolean;
  onLockPick: (filmId: string) => void;
  onUnlockPick: (filmId: string) => void;
  onClose: () => void;
}

export const RouletteModal: React.FC<RouletteModalProps> = ({
  open,
  films,
  reviews,
  hasAnyMatinee,
  defaultMatineeOnly,
  onLockPick,
  onUnlockPick,
  onClose,
}) => {
  const [includeNonFeatures, setIncludeNonFeatures] = useState(false);
  const [matineeOnly, setMatineeOnly] = useState(defaultMatineeOnly);
  const [candidateId, setCandidateId] = useState<string | null>(null);
  const [peeked, setPeeked] = useState(false);

  useEffect(() => {
    if (open) {
      setMatineeOnly(defaultMatineeOnly);
    }
  }, [open, defaultMatineeOnly]);

  const pool = useMemo(
    () => getRoulettePool(films, reviews, includeNonFeatures, matineeOnly),
    [films, reviews, includeNonFeatures, matineeOnly],
  );

  const lockedPicks = useMemo(
    () => films.filter((f) => reviews[f.id]?.status === "roulette"),
    [films, reviews],
  );

  const candidate = useMemo(
    () => pool.find((f) => f.id === candidateId) ?? null,
    [pool, candidateId],
  );

  useEffect(() => {
    if (!open) return;
    setPeeked(false);
    setCandidateId((prev) => {
      if (prev && pool.some((f) => f.id === prev)) return prev;
      return pickRandomFilm(pool, null)?.id ?? null;
    });
  }, [open, pool]);

  if (!open) return null;

  const handleSpin = () => {
    setPeeked(false);
    const next = pickRandomFilm(pool, candidate?.id ?? null);
    setCandidateId(next?.id ?? null);
  };

  const handleLock = () => {
    if (!candidate) return;
    const lockedId = candidate.id;
    onLockPick(lockedId);
    setPeeked(false);
    const remaining = pool.filter((f) => f.id !== lockedId);
    setCandidateId(pickRandomFilm(remaining, null)?.id ?? null);
  };

  return (
    <div
      className="overlay-backdrop centered"
      role="dialog"
      aria-modal="true"
      aria-label="Blind Roulette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="panel-header">
          <div>
            <h2>🎲 Blind Roulette</h2>
            <div style={{ fontSize: "0.84rem", color: "var(--stone)" }}>
              Pick mystery wildcards from unreviewed films without spoiling them.
            </div>
          </div>
          <button
            type="button"
            className="close-btn"
            onClick={onClose}
            aria-label="Close Blind Roulette"
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="checkbox-row">
            <span className="pill pill-status-roulette">
              {lockedPicks.length} of ~2 Blind Wildcards Locked
            </span>
            <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
              {hasAnyMatinee && (
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={matineeOnly}
                    onChange={(e) => setMatineeOnly(e.target.checked)}
                  />
                  ☀ Matinee Pass only
                </label>
              )}
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={includeNonFeatures}
                  onChange={(e) => setIncludeNonFeatures(e.target.checked)}
                />
                Include non-features ({pool.length} left)
              </label>
            </div>
          </div>

          {candidate ? (
            <div className="roulette-mystery-box">
              <div className="badge-row" style={{ justifyContent: "center" }}>
                <span className="pill pill-section">
                  {candidate.sections.join(" · ")}
                </span>
                {candidate.hasMatinee && (
                  <span className="pill pill-online">☀ Matinee Pass</span>
                )}
                {candidate.runtime > 0 && (
                  <span className="pill pill-meta">{candidate.runtime} min</span>
                )}
                {candidate.country && (
                  <span className="pill pill-meta">{candidate.country}</span>
                )}
                {candidate.language && (
                  <span className="pill pill-meta">{candidate.language}</span>
                )}
              </div>

              <h3 className="roulette-mystery-title">{candidate.name}</h3>

              {!peeked ? (
                <div className="roulette-spoiler-shield">
                  🙈 Synopsis, still, director, cast, and trailer are hidden so you go
                  in totally blind!
                </div>
              ) : (
                <div className="roulette-spoiler-shield" style={{ textAlign: "left", color: "var(--cream-soft)" }}>
                  <div>{candidate.shortDescription}</div>
                  {candidate.directors.length > 0 && (
                    <div style={{ marginTop: 6, color: "var(--stone)" }}>
                      {candidate.creatorRole}:{" "}
                      {candidate.directors.map((d) => d.name).join(", ")}
                    </div>
                  )}
                </div>
              )}

              <div className="btn-row" style={{ justifyContent: "center", marginTop: 6 }}>
                <button
                  type="button"
                  className="nav-btn primary"
                  onClick={handleLock}
                >
                  🎲 Lock Blind Pick
                </button>
                <button
                  type="button"
                  className="nav-btn"
                  onClick={handleSpin}
                  disabled={pool.length <= 1}
                >
                  ↻ Spin Again
                </button>
                {!peeked && (
                  <button
                    type="button"
                    className="nav-btn"
                    onClick={() => setPeeked(true)}
                  >
                    Peek (Spoils)
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="roulette-mystery-box">
              <p style={{ color: "var(--stone)", margin: 0 }}>
                Every eligible film in this pool has already been reviewed or locked!
              </p>
            </div>
          )}

          {lockedPicks.length > 0 && (
            <div className="modal-section">
              <h3>Locked Blind Picks ({lockedPicks.length})</h3>
              {lockedPicks.map((pick) => (
                <div
                  key={pick.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                    padding: "8px 10px",
                    borderRadius: 8,
                    background: "rgba(0,0,0,0.24)",
                  }}
                >
                  <div>
                    <strong>{pick.name}</strong>{" "}
                    <span style={{ color: "var(--stone)", fontSize: "0.84rem" }}>
                      ({pick.sections[0]}, {pick.runtime}m)
                    </span>
                  </div>
                  <button
                    type="button"
                    className="synopsis-toggle"
                    onClick={() => onUnlockPick(pick.id)}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
