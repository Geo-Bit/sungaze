import React, { useEffect, useState } from "react";
import type { FilmReview, ReviewStatus } from "../types/film.ts";

interface TriageBarProps {
  currentFilmId?: string | null;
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
  currentFilmId,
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
  const [mobileNoteOpen, setMobileNoteOpen] = useState(false);

  useEffect(() => {
    setMobileNoteOpen(false);
  }, [currentFilmId]);

  const activeStatus = currentReview?.status;
  const noteValue = currentReview?.note ?? "";
  const hasNote = noteValue.trim().length > 0;

  const handleToggleMobileNote = () => {
    setMobileNoteOpen((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => {
          noteInputRef.current?.focus();
        }, 0);
      }
      return next;
    });
  };

  return (
    <>
      {undoMessage && (
        <div className="undo-toast" role="status" aria-live="polite">
          <span>{undoMessage}</span>
          <button type="button" onClick={onUndo}>
            Undo <span className="kbd-hint">Z</span>
          </button>
        </div>
      )}

      <footer className={`triage-dock${mobileNoteOpen ? " note-open" : ""}`}>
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
              <span className="vote-icon" aria-hidden="true">★</span>
              <span className="vote-label">Must See</span>
              <span className="kbd-hint">1</span>
            </button>
            <button
              type="button"
              className={`vote-btn interested${activeStatus === "interested" ? " active" : ""}`}
              onClick={() => onVote("interested")}
              disabled={disabled}
            >
              <span className="vote-icon" aria-hidden="true">✓</span>
              <span className="vote-label">Interested</span>
              <span className="kbd-hint">2</span>
            </button>
            <button
              type="button"
              className={`vote-btn pass${activeStatus === "pass" ? " active" : ""}`}
              onClick={() => onVote("pass")}
              disabled={disabled}
            >
              <span className="vote-icon" aria-hidden="true">✕</span>
              <span className="vote-label">Pass</span>
              <span className="kbd-hint">3</span>
            </button>
            <button
              type="button"
              className={`vote-btn note-toggle-btn${mobileNoteOpen ? " active" : ""}${
                hasNote ? " has-note" : ""
              }`}
              onClick={handleToggleMobileNote}
              disabled={disabled}
              aria-expanded={mobileNoteOpen}
              aria-label={hasNote ? "Edit film note" : "Add film note"}
            >
              <span className="vote-icon" aria-hidden="true">✎</span>
              <span className="vote-label">Note</span>
              {hasNote && <span className="note-dot" aria-hidden="true" />}
            </button>
          </div>

          <div className="note-wrap">
            <input
              ref={noteInputRef}
              type="text"
              className="note-input"
              value={noteValue}
              onChange={(e) => onNoteChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && mobileNoteOpen) {
                  setMobileNoteOpen(false);
                  e.currentTarget.blur();
                }
              }}
              placeholder='✎ Add note (e.g. "Great matinee pick")… [N]'
              disabled={disabled}
              aria-label="Film note"
            />
            <button
              type="button"
              className="note-done-btn"
              onClick={() => {
                setMobileNoteOpen(false);
                noteInputRef.current?.blur();
              }}
            >
              Done
            </button>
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
