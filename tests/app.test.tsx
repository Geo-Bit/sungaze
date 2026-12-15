import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EnrichedProgram } from "../src/types/film.ts";
import { App } from "../src/App.tsx";
import { STORAGE_KEY } from "../src/lib/storage.ts";

const mockProgram: EnrichedProgram = {
  generatedAt: "2026-12-14T18:00:00.000Z",
  festival: "Sundance 2027",
  sourceStats: {
    rawCount: 2,
    filteredCount: 2,
    withTrailer: 1,
    withDirectorHistory: 1,
    tmdbEnabled: false,
  },
  films: [
    {
      id: "film-dennis",
      name: "Dennis",
      url: "https://festival.sundance.org/program/film/film-dennis",
      sections: ["Premieres"],
      category: "feature",
      formats: ["Film", "Feature"],
      genres: ["Romance"],
      interests: [],
      accessibility: [],
      runtime: 117,
      country: "United Kingdom",
      language: "English",
      year: "2026",
      availableOnline: false,
      creatorRole: "Director",
      directors: [
        {
          name: "Emily Mortimer",
          previousWorks: [{ title: "The Pursuit of Love", year: "2021" }],
        },
      ],
      cast: ["Yura Borisov", "Alison Oliver"],
      additionalCast: [],
      shortDescription: "An English girl falls for a poet in 1990s Moscow.",
      fullDescription: "An English girl falls for a poet in 1990s Moscow.",
      stillImage: "https://example.com/dennis.png",
      trailer: {
        url: "https://www.youtube.com/watch?v=abc123def45",
        embedUrl: "https://www.youtube-nocookie.com/embed/abc123def45?rel=0",
        provider: "youtube",
        source: "youtube",
      },
      priorityScore: 72,
      priorityRank: 1,
      priorityBreakdown: { section: 45, pedigree: 11, buzz: 6, readiness: 10 },
    },
    {
      id: "film-secret",
      name: "Second Feature",
      url: "https://festival.sundance.org/program/film/film-secret",
      sections: ["U.S. Dramatic Competition"],
      category: "feature",
      formats: ["Film", "Feature"],
      genres: ["Drama"],
      interests: [],
      accessibility: [],
      runtime: 99,
      country: "United States",
      language: "English",
      year: "2027",
      availableOnline: true,
      creatorRole: "Director",
      directors: [{ name: "Indie Auteur", previousWorks: [] }],
      cast: ["Lead Star"],
      additionalCast: [],
      shortDescription: "TOP SECRET SECOND FILM SYNOPSIS",
      fullDescription: "TOP SECRET SECOND FILM SYNOPSIS",
      stillImage: "https://example.com/second.jpg",
      trailer: null,
      priorityScore: 60,
      priorityRank: 2,
      priorityBreakdown: { section: 40, pedigree: 11, buzz: 6, readiness: 3 },
    },
  ],
};

describe("Sungaze App integration", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.location.hash = "";
  });

  afterEach(() => {
    cleanup();
  });

  it("renders top film with director history, supports keyboard triage + undo, and persists to localStorage", async () => {
    render(<App initialProgram={mockProgram} />);

    expect(screen.getByRole("heading", { name: "Dennis" })).toBeInTheDocument();
    expect(screen.getByText(/The Pursuit of Love/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Watch Trailer/i })).toBeInTheDocument();

    // Press "1" -> Must See on Dennis and advance to Second Feature (which has no trailer)
    fireEvent.keyDown(window, { key: "1" });
    expect(screen.getByRole("heading", { name: "Second Feature" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Watch Trailer/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Search Trailer on YouTube/i)).not.toBeInTheDocument();

    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
    expect(saved.reviews["film-dennis"].status).toBe("must_see");

    // Press "z" -> Undo returns to Dennis and clears the vote
    fireEvent.keyDown(window, { key: "z" });
    expect(screen.getByRole("heading", { name: "Dennis" })).toBeInTheDocument();
    const afterUndo = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
    expect(afterUndo.reviews["film-dennis"]).toBeUndefined();
  });

  it("does not trigger triage hotkeys while typing inside the note input", async () => {
    const user = userEvent.setup();
    render(<App initialProgram={mockProgram} />);

    const noteInput = screen.getByLabelText("Film note");
    await user.click(noteInput);
    await user.type(noteInput, "10am matinee pick");

    // Still on Dennis, not voted/advanced
    expect(screen.getByRole("heading", { name: "Dennis" })).toBeInTheDocument();
    expect(noteInput).toHaveValue("10am matinee pick");
  });

  it("keeps Blind Roulette candidates spoiler-free and locks picks cleanly", async () => {
    const user = userEvent.setup();
    render(<App initialProgram={mockProgram} />);

    // First vote on Dennis so only Second Feature remains in unreviewed roulette pool
    fireEvent.keyDown(window, { key: "2" });

    // Open Blind Roulette via button
    await user.click(screen.getByRole("button", { name: /Blind Roulette/i }));

    const dialog = screen.getByRole("dialog", { name: "Blind Roulette" });
    expect(dialog).toHaveTextContent("Second Feature");
    expect(dialog).not.toHaveTextContent("TOP SECRET SECOND FILM SYNOPSIS");
    expect(dialog).not.toHaveTextContent("Lead Star");

    await user.click(screen.getByRole("button", { name: /Lock Blind Pick/i }));

    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
    expect(saved.reviews["film-secret"].status).toBe("roulette");
  });

  it("imports a flat-file JSON session via Save / Share modal", async () => {
    const user = userEvent.setup();
    render(<App initialProgram={mockProgram} />);

    await user.click(screen.getByRole("button", { name: /Save \/ Share/i }));

    const fileInput = screen.getByLabelText("Import session JSON file");
    const jsonPayload = JSON.stringify({
      version: 1,
      exportedAt: "2026-12-14T19:00:00.000Z",
      currentFilmId: "film-secret",
      reviews: {
        "film-dennis": {
          status: "must_see",
          note: "Imported note",
          updatedAt: "2026-12-14T19:00:00.000Z",
        },
      },
    });
    const file = new File([jsonPayload], "session.json", {
      type: "application/json",
    });
    // Polyfill File.prototype.text in jsdom if needed
    Object.defineProperty(file, "text", {
      value: async () => jsonPayload,
    });

    await user.upload(fileInput, file);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Replace Current Session/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /Replace Current Session/i }));

    await waitFor(() => {
      expect(screen.getByText(/Loaded 1 review\(s\)/i)).toBeInTheDocument();
    });

    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
    expect(saved.reviews["film-dennis"].status).toBe("must_see");
    expect(saved.reviews["film-dennis"].note).toBe("Imported note");
  });
});
