import React from "react";
import type { FilmReview, ReviewStatus } from "../types/film.ts";

interface TriageBarProps {
  currentReview?: FilmReview;
  canPrev: boolean;
  canNext: boolean;
  disabled?: boolean;
  noteInputRef: React.RefObject<HTMLInputElement | null>;
  onVote: (status: Exclude<ReviewStatus, "roulette">) => void;
  onNoteChange: (note: string) => void;
  onPrev: () => void;
  onNext: () => void;
  undoMessage: string | null;
  onUndo: () => void;
}

export const TriageBar: React.FC<TriageBarProps> = ({
  currentReview,
  canPrev,
  canNext,
  disabled = false,
  noteInputRef,
  onVote,
  onNoteChange,
  onPrev,
  onNext,
  undoMessage,
  onUndo,
}) => {
  const activeStatus = currentReview?.status;

  return (
    <>
      {undoMessage && (
        <div className="undo-toast" role="status" aria-live="polite">
          <span>{undoMessage}</span>
          <button type="button" onClick={onUndo}>
            Undo [Z]
          </button>
        </div>
      )}

      <footer className="triage-dock">
        <div className="triage-inner">
          <button
            type="button"
            className="nav-arrow-btn"
            onClick={onPrev}
            disabled={!canPrev}
            aria-label="Previous film"
            title="Previous film (Left arrow)"
          >
            ←
          </button>

          <div className="triage-buttons">
            <button
              type="button"
              className={`vote-btn must${activeStatus === "must_see" ? " active" : ""}`}
              onClick={() => onVote("must_see")}
              disabled={disabled}
            >
              ★ Must See <span className="kbd-hint">1</span>
            </button>
            <button
              type="button"
              className={`vote-btn interested${activeStatus === "interested" ? " active" : ""}`}
              onClick={() => onVote("interested")}
              disabled={disabled}
            >
              ✓ Interested <span className="kbd-hint">2</span>
            </button>
            <button
              type="button"
              className={`vote-btn pass${activeStatus === "pass" ? " active" : ""}`}
              onClick={() => onVote("pass")}
              disabled={disabled}
            >
              ✕ Pass <span className="kbd-hint">3</span>
            </button>
          </div>

          <div className="note-wrap">
            <input
              ref={noteInputRef}
              type="text"
              className="note-input"
              value={currentReview?.note ?? ""}
              onChange={(e) => onNoteChange(e.target.value)}
              placeholder='✎ Add note (e.g. "Great matinee pick")… [N]'
              disabled={disabled}
              aria-label="Film note"
            />
          </div>

          <button
            type="button"
            className="nav-arrow-btn"
            onClick={onNext}
            disabled={!canNext}
            aria-label="Next film"
            title="Next film (Right arrow)"
          >
            →
          </button>
        </div>

        <div className="kbd-legend" aria-hidden="true">
          <span>
            <span className="kbd-hint">←</span> <span className="kbd-hint">→</span> Browse
          </span>
          <span>
            <span className="kbd-hint">1</span> <span className="kbd-hint">2</span>{" "}
            <span className="kbd-hint">3</span> Vote &amp; Advance
          </span>
          <span>
            <span className="kbd-hint">Space</span> Trailer
          </span>
          <span>
            <span className="kbd-hint">N</span> Note
          </span>
          <span>
            <span className="kbd-hint">Q</span> Queue
          </span>
          <span>
            <span className="kbd-hint">M</span> Matinee Pass
          </span>
          <span>
            <span className="kbd-hint">P</span> Planner
          </span>
          <span>
            <span className="kbd-hint">R</span> Blind Roulette
          </span>
          <span>
            <span className="kbd-hint">S</span> Save / Load / Share
          </span>
          <span>
            <span className="kbd-hint">Z</span> Undo
          </span>
        </div>
      </footer>
    </>
  );
};
