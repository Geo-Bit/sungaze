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
      hasMatinee: false,
      screeningSlots: [
        {
          date: "2027-01-22",
          dayLabel: "Fri, Jan 22",
          timeLabel: "7:30 PM",
          hour: 19,
          venue: "Boulder Theater",
          isMatineePass: false,
        },
      ],
      creatorRole: "Director",
      directors: [
        {
          name: "Emily Mortimer",
          previousWorks: [{ title: "The Pursuit of Love", year: "2021" }],
        },
      ],
      cast: ["Yura Borisov", "Alison Oliver"],
      castMembers: [
        { name: "Yura Borisov", imageUrl: "https://example.com/yura.jpg", knownFor: "Anora" },
        { name: "Alison Oliver", knownFor: "Saltburn" },
      ],
      additionalCast: [],
      keyCrew: [
        { role: "Exec. Producers", names: ["Rian Johnson", "Ram Bergman"], highlight: true },
        { role: "Music", names: ["George Vjestica"] },
      ],
      shortDescription: "An English girl falls for a poet in 1990s Moscow.",
      fullDescription: "An English girl falls for a poet in 1990s Moscow.",
      stillImage: "https://example.com/dennis.png",
      stillImages: ["https://example.com/dennis.png"],
      trailer: {
        url: "https://www.youtube.com/watch?v=abc123def45",
        embedUrl: "https://www.youtube-nocookie.com/embed/abc123def45?rel=0",
        provider: "youtube",
        source: "youtube",
      },
      directorVibeTrailer: null,
      meetTheArtist: null,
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
      hasMatinee: true,
      screeningSlots: [
        {
          date: "2027-01-27",
          dayLabel: "Wed, Jan 27",
          timeLabel: "2:00 PM",
          hour: 14,
          venue: "Roe Green Theatre",
          isMatineePass: true,
        },
      ],
      creatorRole: "Director",
      directors: [{ name: "Indie Auteur", previousWorks: [{ title: "Past Gem", year: "2022" }] }],
      cast: ["Lead Star"],
      castMembers: [{ name: "Lead Star" }],
      additionalCast: [],
      keyCrew: [],
      shortDescription: "TOP SECRET SECOND FILM SYNOPSIS",
      fullDescription: "TOP SECRET SECOND FILM SYNOPSIS",
      stillImage: "https://example.com/second.jpg",
      stillImages: ["https://example.com/second.jpg", "https://example.com/second-2.jpg"],
      trailer: null,
      directorVibeTrailer: {
        workTitle: "Past Gem",
        workYear: "2022",
        directorName: "Indie Auteur",
        trailer: {
          url: "https://www.youtube.com/watch?v=vibe1234567",
          embedUrl: "https://www.youtube-nocookie.com/embed/vibe1234567?rel=0",
          provider: "youtube",
          source: "youtube",
        },
      },
      meetTheArtist: {
        url: "https://www.youtube.com/watch?v=mta12345678",
        embedUrl: "https://www.youtube-nocookie.com/embed/mta12345678?rel=0",
        title: "Meet the Artist 2027: Indie Auteur on “Second Feature”",
        duration: "1:45",
      },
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
    // Cast portrait strip & Behind the Camera credits render
    expect(screen.getByAltText("Yura Borisov")).toBeInTheDocument();
    expect(screen.getByText("Anora")).toBeInTheDocument();
    expect(screen.getByText(/Rian Johnson, Ram Bergman/)).toBeInTheDocument();

    // Press "1" -> Must See on Dennis and advance to Second Feature (no official trailer, but has Vibe + Meet the Artist + 2 stills)
    fireEvent.keyDown(window, { key: "1" });
    expect(screen.getByRole("heading", { name: "Second Feature" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Watch Trailer/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Search Trailer on YouTube/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Director’s Vibe/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Meet the Artist/i })).toBeInTheDocument();
    expect(screen.getByText("1/2")).toBeInTheDocument();

    // Clicking Director's Vibe opens inline embed with clear previous-work warning banner
    fireEvent.click(screen.getByRole("button", { name: /Director’s Vibe/i }));
    expect(screen.getByText(/DIRECTOR’S PREVIOUS WORK/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Back to Still/i }));

    // Multi-still switcher cycles from still 1/2 to 2/2
    fireEvent.click(screen.getByRole("button", { name: "Next still" }));
    expect(screen.getByText("2/2")).toBeInTheDocument();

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

  it("toggles Matinee Pass quick filter via TopBar button / M hotkey and filters by festival day in Queue drawer", async () => {
    const user = userEvent.setup();
    render(<App initialProgram={mockProgram} />);

    // Initially on Dennis (evening only), Boulder Showtimes chip renders
    expect(screen.getByRole("heading", { name: "Dennis" })).toBeInTheDocument();
    expect(screen.getByText(/Fri, Jan 22 · 7:30 PM/)).toBeInTheDocument();

    // Toggle Matinee Pass via TopBar button -> filters immediately to Second Feature (1 / 1)
    const matineeBtn = screen.getByRole("button", { name: /Matinee Pass/i });
    await user.click(matineeBtn);
    expect(matineeBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { name: "Second Feature" })).toBeInTheDocument();
    expect(screen.getByText(/Wed, Jan 27 · 2:00 PM/)).toBeInTheDocument();
    expect(screen.getByLabelText("Queue position")).toHaveTextContent("1 / 1");

    // Open Queue drawer and verify Schedule + Festival Day selectors reflect active Matinee filter
    await user.click(screen.getByRole("button", { name: /Queue & Filters/i }));
    expect(screen.getByLabelText("Filter by schedule")).toHaveValue("matinee_pass");
    await user.selectOptions(screen.getByLabelText("Filter by festival day"), "2027-01-22");
    expect(screen.getByText(/No films match the current filters/i)).toBeInTheDocument();
  });

  it("opens Schedule Planner, schedules Must See + Interested picks, applies availability constraints, and pins/removes slots", async () => {
    const user = userEvent.setup();
    render(<App initialProgram={mockProgram} />);

    // Flag Dennis as Must See (Fri Jan 22, 7:30 PM) and Second Feature as Interested (Wed Jan 27, 2:00 PM)
    fireEvent.keyDown(window, { key: "1" });
    fireEvent.keyDown(window, { key: "2" });

    // Switch to Planner mode via P hotkey
    fireEvent.keyDown(window, { key: "p" });

    // Both films appear scheduled on the calendar initially (default All Days, 8 AM - 11 PM)
    expect(screen.getByRole("region", { name: "Schedule planner constraints" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Dennis/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Second Feature/i })).toBeInTheDocument();

    // Narrow default end time to 4:00 PM (960) -> Dennis (7:30 PM) moves to Unscheduled ("Outside Window") while Second Feature (2:00 PM - 3:39 PM) stays scheduled!
    await user.selectOptions(screen.getByLabelText("Default available end time"), "960");
    expect(screen.getByText("Outside Window")).toBeInTheDocument();

    // Click Second Feature block -> opens Slot Inspector -> Pin it, then Remove it
    await user.click(screen.getByRole("button", { name: /Second Feature/i }));
    const inspector = screen.getByRole("region", { name: "Inspect Second Feature" });
    expect(inspector).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Pin Showing/i }));
    expect(screen.getByRole("button", { name: /Unpin Showing/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.getByText("Removed")).toBeInTheDocument();

    // Restore Second Feature from Unscheduled sidebar
    await user.click(screen.getByRole("button", { name: /\+ Restore to Schedule/i }));
    expect(screen.queryByText("Removed")).not.toBeInTheDocument();
  });

  it("supports mobile overflow menu, expandable note drawer, and horizontal swipe film navigation", async () => {
    const user = userEvent.setup();
    render(<App initialProgram={mockProgram} />);

    // Open mobile overflow menu, verify aria-expanded, and trigger Blind Roulette which closes the menu
    const moreBtn = screen.getByRole("button", { name: "More options" });
    expect(moreBtn).toHaveAttribute("aria-expanded", "false");
    await user.click(moreBtn);
    expect(moreBtn).toHaveAttribute("aria-expanded", "true");
    await user.click(screen.getByRole("button", { name: /Blind Roulette/i }));
    expect(screen.getByRole("dialog", { name: "Blind Roulette" })).toBeInTheDocument();
    expect(moreBtn).toHaveAttribute("aria-expanded", "false");
    await user.click(screen.getByRole("button", { name: "Close Blind Roulette" }));

    // Toggle expandable mobile note drawer, type a note, vote, and verify note preview renders in dossier
    const noteToggle = screen.getByRole("button", { name: "Add film note" });
    expect(noteToggle).toHaveAttribute("aria-expanded", "false");
    await user.click(noteToggle);
    expect(noteToggle).toHaveAttribute("aria-expanded", "true");

    const noteInput = screen.getByLabelText("Film note");
    await user.type(noteInput, "Great date night pick");
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(noteToggle).toHaveAttribute("aria-expanded", "false");

    // Swipe left on stage advances from Dennis to Second Feature
    const stageMain = screen.getByRole("main");
    fireEvent.touchStart(stageMain, { touches: [{ clientX: 280, clientY: 200 }] });
    fireEvent.touchEnd(stageMain, { changedTouches: [{ clientX: 160, clientY: 210 }] });
    expect(screen.getByRole("heading", { name: "Second Feature" })).toBeInTheDocument();

    // Vertical scroll gesture does NOT change film
    fireEvent.touchStart(stageMain, { touches: [{ clientX: 200, clientY: 320 }] });
    fireEvent.touchEnd(stageMain, { changedTouches: [{ clientX: 190, clientY: 120 }] });
    expect(screen.getByRole("heading", { name: "Second Feature" })).toBeInTheDocument();

    // Swipe right returns to Dennis
    fireEvent.touchStart(stageMain, { touches: [{ clientX: 100, clientY: 200 }] });
    fireEvent.touchEnd(stageMain, { changedTouches: [{ clientX: 220, clientY: 205 }] });
    expect(screen.getByRole("heading", { name: "Dennis" })).toBeInTheDocument();
  });

  it("renders mobile Day Agenda view by default on phone viewports with day filter, Grid toggle, and collapsible controls", async () => {
    const user = userEvent.setup();
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("767px"),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;

    try {
      render(<App initialProgram={mockProgram} />);
      fireEvent.keyDown(window, { key: "1" });
      fireEvent.keyDown(window, { key: "2" });
      fireEvent.keyDown(window, { key: "p" });

      // Collapsible controls bar toggles aria-expanded
      const filtersToggle = screen.getByRole("button", { name: /Filters & Presets/i });
      expect(filtersToggle).toHaveAttribute("aria-expanded", "false");
      await user.click(filtersToggle);
      expect(filtersToggle).toHaveAttribute("aria-expanded", "true");

      // Mobile defaults to Agenda view showing day filter tabs and scheduled agenda cards
      expect(screen.getByRole("tablist", { name: "Filter agenda by day" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Dennis/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Second Feature/i })).toBeInTheDocument();

      // Filter agenda to Wed 27 -> only Second Feature remains visible
      await user.click(screen.getByRole("tab", { name: /Wed 27/i }));
      expect(screen.queryByRole("button", { name: /Dennis/i })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Second Feature/i })).toBeInTheDocument();

      // Switch to Time Grid mode
      await user.click(screen.getByRole("button", { name: "Time Grid" }));
      expect(screen.queryByRole("tablist", { name: "Filter agenda by day" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Dennis/i })).toBeInTheDocument();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });
});
