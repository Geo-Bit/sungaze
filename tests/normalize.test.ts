import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type { RawFilm, RawProgramFile } from "../scripts/lib/types.ts";
import {
  cleanText,
  isPlaceholderFilm,
  normalizeFilm,
  normalizeProgram,
} from "../scripts/lib/normalize.ts";

describe("normalizeProgram", () => {
  it("filters out all 6 Sundance CMS QA placeholders from real data/program.json", () => {
    const rawPath = path.resolve(process.cwd(), "data/program.json");
    const raw = JSON.parse(fs.readFileSync(rawPath, "utf8")) as RawProgramFile;
    const normalized = normalizeProgram(raw.films);

    expect(raw.films.length).toBe(142);
    expect(normalized.length).toBe(136);

    const names = new Set(normalized.map((f) => f.name));
    expect(names.has("A Fake Show")).toBe(false);
    expect(names.has("Fake Premiere 1")).toBe(false);
    expect(names.has("the Stremmer Man")).toBe(false);
    expect(names.has("the testpafds")).toBe(false);
    expect(names.has("Fake World Comp Doc 1")).toBe(false);
    expect(names.has("Fake World Comp Dramatic 1")).toBe(false);

    // Real entries with unusual casing or no section must be kept
    expect(names.has("bags")).toBe(true);
    expect(names.has("Artou")).toBe(true);
  });

  it("collapses double whitespace, strips N/A genres, and assigns New Frontier to unsectioned works", () => {
    const sample: RawFilm = {
      id: "abc123",
      name: "The  Animated Mind of Oliver Sacks",
      url: "https://festival.sundance.org/program/film/abc123",
      sections: [],
      formats: ["Film", "Feature"],
      genres: ["N/A", "Nonfiction"],
      interests: ["N/A", "Biography"],
      accessibility: ["Closed Caption"],
      runtime: 95,
      country: "United States",
      language: "English",
      year: "2027",
      director: "",
      cast: "Jane  Doe, John Smith",
      additionalCast: "",
      credits: {
        "Lead Artist": "Ada  Lovelace",
      },
      shortDescription: "A documentary journey.  ",
      description:
        "A documentary journey.\n\nThis film contains mature content and may not be appropriate for all ages.\n\n Available online for public.",
      stillImage: "https://example.com/still.jpg",
      trailerUrl: "",
    };

    const result = normalizeFilm(sample);
    expect(result.name).toBe("The Animated Mind of Oliver Sacks");
    expect(result.sections).toEqual(["New Frontier"]);
    expect(result.category).toBe("new_frontier");
    expect(result.genres).toEqual(["Nonfiction"]);
    expect(result.interests).toEqual(["Biography"]);
    expect(result.creatorRole).toBe("Lead Artist");
    expect(result.creatorNames).toEqual(["Ada Lovelace"]);
    expect(result.cast).toEqual(["Jane Doe", "John Smith"]);
    expect(result.availableOnline).toBe(true);
    expect(result.shortDescription).toBe("A documentary journey.");
    expect(result.fullDescription).not.toContain("Available online for public");
    expect(result.stillImages).toEqual(["https://example.com/still.jpg"]);
  });

  it("extracts highlighted Behind-the-Camera credits without repeating the director as writer", () => {
    const rawPath = path.resolve(process.cwd(), "data/program.json");
    const raw = JSON.parse(fs.readFileSync(rawPath, "utf8")) as RawProgramFile;
    const turpentineRaw = raw.films.find((f) => f.name === "Turpentine")!;
    const turpentine = normalizeFilm(turpentineRaw);

    const roles = turpentine.keyCrew.map((c) => c.role);
    expect(roles).toContain("Exec. Producers");
    expect(roles).toContain("Cinematography");
    expect(roles).toContain("Music");
    expect(roles).toContain("Writer");

    const ep = turpentine.keyCrew.find((c) => c.role === "Exec. Producers");
    expect(ep?.highlight).toBe(true);
    expect(ep?.names).toContain("Rian Johnson");
    expect(ep?.names).toContain("Ram Bergman");
  });

  it("detects QA test placeholder entries cleanly", () => {
    expect(cleanText("  Emily   Mortimer  ")).toBe("Emily Mortimer");
    expect(
      isPlaceholderFilm({
        id: "1",
        name: "the testpafds",
        url: "",
        sections: ["U.S. Dramatic Competition"],
        formats: ["Film", "Feature"],
        genres: [],
        interests: [],
        accessibility: [],
        runtime: 123,
        country: "US",
        language: "English",
        year: "2027",
        director: "test qa",
        cast: "",
        additionalCast: "",
        credits: { director: "test qa" },
        shortDescription: "asdad",
        description: "asdad",
        stillImage: "",
        trailerUrl: "",
      }),
    ).toBe(true);
  });
});
