import { describe, expect, it } from "vitest";
import type { FilmReview } from "../src/types/film.ts";
import {
  buildExportFilename,
  mergeReviews,
  parseSessionFile,
  serializeSessionFile,
} from "../src/lib/sessionFile.ts";

describe("flat-file JSON session export/import", () => {
  const validIds = new Set(["f1", "f2", "f3"]);

  it("round-trips votes, notes, Blind Roulette picks, and cursor position", () => {
    const reviews: Record<string, FilmReview> = {
      f1: { status: "must_see", note: "Matinee must", updatedAt: "2026-12-14T18:00:00.000Z" },
      f2: { status: "roulette", updatedAt: "2026-12-14T18:05:00.000Z" },
    };
    const json = serializeSessionFile(reviews, "f2");
    const parsed = parseSessionFile(json, validIds);

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.ignoredCount).toBe(0);
      expect(parsed.snapshot.currentFilmId).toBe("f2");
      expect(parsed.snapshot.reviews).toEqual(reviews);
    }
  });

  it("drops unknown film IDs safely and reports ignoredCount", () => {
    const payload = JSON.stringify({
      version: 1,
      exportedAt: "2026-12-14T18:00:00.000Z",
      currentFilmId: "gone-id",
      reviews: {
        f1: { status: "interested", note: "Fun cast", updatedAt: "2026-12-14T18:00:00.000Z" },
        "gone-id": { status: "pass", updatedAt: "2026-12-14T18:00:00.000Z" },
      },
    });
    const parsed = parseSessionFile(payload, validIds);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.ignoredCount).toBe(1);
      expect(parsed.snapshot.currentFilmId).toBeNull();
      expect(Object.keys(parsed.snapshot.reviews)).toEqual(["f1"]);
    }
  });

  it("rejects malformed JSON, unsupported version, and invalid status values", () => {
    expect(parseSessionFile("not json", validIds).ok).toBe(false);
    expect(parseSessionFile(JSON.stringify({ version: 2, reviews: {} }), validIds).ok).toBe(false);
    expect(
      parseSessionFile(
        JSON.stringify({
          version: 1,
          exportedAt: "2026-12-14T18:00:00.000Z",
          currentFilmId: null,
          reviews: { f1: { status: "maybe_later", updatedAt: "2026-12-14T18:00:00.000Z" } },
        }),
        validIds,
      ).ok,
    ).toBe(false);
  });

  it("merges preferring newer updatedAt and replaces cleanly in replace mode", () => {
    const current: Record<string, FilmReview> = {
      f1: { status: "interested", note: "Old note", updatedAt: "2026-12-14T10:00:00.000Z" },
      f2: { status: "pass", updatedAt: "2026-12-14T15:00:00.000Z" },
    };
    const incoming: Record<string, FilmReview> = {
      f1: { status: "must_see", note: "New note", updatedAt: "2026-12-14T16:00:00.000Z" },
      f2: { status: "interested", updatedAt: "2026-12-14T12:00:00.000Z" },
      f3: { status: "roulette", updatedAt: "2026-12-14T14:00:00.000Z" },
    };

    const merged = mergeReviews(current, incoming, "merge");
    expect(merged.f1.status).toBe("must_see");
    expect(merged.f1.note).toBe("New note");
    expect(merged.f2.status).toBe("pass");
    expect(merged.f3.status).toBe("roulette");

    const replaced = mergeReviews(current, incoming, "replace");
    expect(replaced).toEqual(incoming);
  });

  it("formats dated export filenames cleanly", () => {
    expect(buildExportFilename(new Date("2026-12-14T20:00:00Z"))).toBe(
      "sungaze-2027-2026-12-14.json",
    );
  });

  it("round-trips optional planner configuration and strips unknown pinned film IDs", () => {
    const reviews: Record<string, FilmReview> = {
      f1: { status: "must_see", updatedAt: "2026-12-21T08:00:00.000Z" },
    };
    const json = serializeSessionFile(reviews, "f1", {
      selectedDays: ["2027-01-25", "2027-01-26"],
      defaultWindow: { startMin: 660, endMin: 960 },
      dayOverrides: { "2027-01-26": { startMin: 720, endMin: 1020 } },
      timeMode: "finish_by",
      bufferMinutes: 30,
      matineePassOnly: true,
      maxTotalTickets: 10,
      maxPerDay: 2,
      includeInterested: true,
      includeRoulette: true,
      pinnedSlots: { f1: "f1|2027-01-25|720", ghost: "ghost|2027-01-25|720" },
      excludedFilmIds: ["f2", "ghost"],
    });

    const parsed = parseSessionFile(json, validIds);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.snapshot.planner?.selectedDays).toEqual(["2027-01-25", "2027-01-26"]);
      expect(parsed.snapshot.planner?.maxTotalTickets).toBe(10);
      expect(parsed.snapshot.planner?.pinnedSlots).toEqual({ f1: "f1|2027-01-25|720" });
      expect(parsed.snapshot.planner?.excludedFilmIds).toEqual(["f2"]);
    }
  });
});
