import React, { useMemo, useRef, useState } from "react";
import type {
  EnrichedFilm,
  FilmReview,
  PlannerConfig,
  SessionSnapshot,
} from "../types/film.ts";
import {
  buildExportFilename,
  parseSessionFile,
  serializeSessionFile,
} from "../lib/sessionFile.ts";
import { encodeShareHash, formatShortlistText } from "../lib/shareLink.ts";

interface SessionModalProps {
  open: boolean;
  films: EnrichedFilm[];
  reviews: Record<string, FilmReview>;
  currentFilmId: string | null;
  plannerConfig?: PlannerConfig;
  onImportSession: (
    snapshot: SessionSnapshot,
    mode: "merge" | "replace",
  ) => void;
  onClearAll: () => void;
  onClose: () => void;
}

export const SessionModal: React.FC<SessionModalProps> = ({
  open,
  films,
  reviews,
  currentFilmId,
  plannerConfig,
  onImportSession,
  onClearAll,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    snapshot: SessionSnapshot;
    ignoredCount: number;
    fileName: string;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    kind: "ok" | "err" | "warn";
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const validIds = useMemo(() => new Set(films.map((f) => f.id)), [films]);
  const shortlistText = useMemo(
    () => formatShortlistText(films, reviews),
    [films, reviews],
  );
  const totalReviewed = Object.keys(reviews).length;

  if (!open) return null;

  const handleDownloadJson = () => {
    const content = serializeSessionFile(reviews, currentFilmId, plannerConfig);
    const blob = new Blob([content], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = buildExportFilename();
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setStatusMessage({
      kind: "ok",
      text: `Exported ${totalReviewed} review(s) to ${buildExportFilename()}.`,
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSessionFile(text, validIds);
      if (!parsed.ok) {
        setPendingImport(null);
        setStatusMessage({ kind: "err", text: parsed.error });
        return;
      }
      setPendingImport({
        snapshot: parsed.snapshot,
        ignoredCount: parsed.ignoredCount,
        fileName: file.name,
      });
      setStatusMessage(null);
    } catch {
      setStatusMessage({ kind: "err", text: "Could not read selected file." });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const applyImport = (mode: "merge" | "replace") => {
    if (!pendingImport) return;
    const count = Object.keys(pendingImport.snapshot.reviews).length;
    onImportSession(pendingImport.snapshot, mode);
    const ignoredNote =
      pendingImport.ignoredCount > 0
        ? ` (${pendingImport.ignoredCount} unrecognized IDs skipped)`
        : "";
    setStatusMessage({
      kind: "ok",
      text: `${mode === "merge" ? "Merged" : "Loaded"} ${count} review(s) from ${pendingImport.fileName}${ignoredNote}.`,
    });
    setPendingImport(null);
  };

  const handleCopyShareLink = async () => {
    const { hash, tooLong } = encodeShareHash(reviews);
    const fullUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setStatusMessage({
        kind: tooLong ? "warn" : "ok",
        text: tooLong
          ? "Share link copied, but it is quite long due to notes — consider using Export JSON for big sessions."
          : "Shareable link copied to clipboard!",
      });
    } catch {
      setStatusMessage({
        kind: "warn",
        text: `Clipboard unavailable — copy this URL manually: ${fullUrl.slice(0, 120)}…`,
      });
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(shortlistText);
      setStatusMessage({
        kind: "ok",
        text: "Shortlist text copied — ready to paste into your group chat!",
      });
    } catch {
      setStatusMessage({
        kind: "warn",
        text: "Clipboard unavailable — select and copy from the box below.",
      });
    }
  };

  const pendingCount = pendingImport
    ? Object.keys(pendingImport.snapshot.reviews).length
    : 0;

  return (
    <div
      className="overlay-backdrop centered"
      role="dialog"
      aria-modal="true"
      aria-label="Save, load, and share session"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="panel-header">
          <div>
            <h2>Save, Load &amp; Share</h2>
            <div style={{ fontSize: "0.84rem", color: "var(--stone)" }}>
              {totalReviewed} of {films.length} films reviewed · Auto-saved in this browser
            </div>
          </div>
          <button
            type="button"
            className="close-btn"
            onClick={onClose}
            aria-label="Close save and share modal"
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          {statusMessage && (
            <div className={`feedback-msg ${statusMessage.kind}`} role="status">
              {statusMessage.text}
            </div>
          )}

          {/* Flat-file JSON Save / Load */}
          <div className="modal-section">
            <h3>Multi-Session Flat File (.json)</h3>
            <p>
              Export all votes, notes, Blind Roulette picks, and your place in the
              queue to a portable JSON file so you can resume on another night or laptop.
            </p>
            <div className="btn-row">
              <button
                type="button"
                className="nav-btn primary"
                onClick={handleDownloadJson}
              >
                ⬇ Export Progress (.json)
              </button>
              <button
                type="button"
                className="nav-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                ⬆ Load Saved File (.json)
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                aria-label="Import session JSON file"
                style={{ display: "none" }}
              />
            </div>

            {pendingImport && (
              <div className="feedback-msg warn">
                <div style={{ marginBottom: 8 }}>
                  Ready to import <strong>{pendingCount}</strong> film review(s) from{" "}
                  <code>{pendingImport.fileName}</code>
                  {pendingImport.ignoredCount > 0
                    ? ` (${pendingImport.ignoredCount} unknown IDs ignored)`
                    : ""}
                  .
                </div>
                <div className="btn-row">
                  <button
                    type="button"
                    className="nav-btn primary"
                    onClick={() => applyImport("merge")}
                  >
                    Merge (Keep Newer)
                  </button>
                  <button
                    type="button"
                    className="nav-btn"
                    onClick={() => applyImport("replace")}
                  >
                    Replace Current Session
                  </button>
                  <button
                    type="button"
                    className="nav-btn"
                    onClick={() => setPendingImport(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Shareable Link & Group Chat Text */}
          <div className="modal-section">
            <h3>Share Shortlist with Friends</h3>
            <p>
              Copy a link encoding your picks, or paste a spoiler-free summary right
              into your group chat (Blind Roulette picks keep their synopses hidden).
            </p>
            <div className="btn-row">
              <button
                type="button"
                className="nav-btn accent-amber"
                onClick={handleCopyShareLink}
                disabled={totalReviewed === 0}
              >
                🔗 Copy Shareable Link
              </button>
              <button
                type="button"
                className="nav-btn"
                onClick={handleCopyText}
                disabled={totalReviewed === 0}
              >
                📋 Copy Text Summary
              </button>
            </div>
            <textarea
              className="text-preview"
              readOnly
              value={shortlistText}
              aria-label="Shortlist text summary"
            />
          </div>

          {/* Reset Session */}
          <div className="modal-section">
            <h3>Start Fresh</h3>
            {!confirmReset ? (
              <div className="btn-row">
                <button
                  type="button"
                  className="nav-btn danger"
                  disabled={totalReviewed === 0}
                  onClick={() => setConfirmReset(true)}
                >
                  Reset All Votes &amp; Notes
                </button>
              </div>
            ) : (
              <div className="btn-row">
                <span style={{ fontSize: "0.86rem", color: "#fecaca" }}>
                  Clear all {totalReviewed} saved votes? (Export JSON first if you want a backup.)
                </span>
                <button
                  type="button"
                  className="nav-btn danger"
                  onClick={() => {
                    onClearAll();
                    setConfirmReset(false);
                    setStatusMessage({
                      kind: "ok",
                      text: "Session cleared.",
                    });
                  }}
                >
                  Yes, Clear Everything
                </button>
                <button
                  type="button"
                  className="nav-btn"
                  onClick={() => setConfirmReset(false)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
