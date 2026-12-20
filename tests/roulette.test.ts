import { describe, expect, it } from "vitest";
import type { EnrichedFilm, FilmReview } from "../src/types/film.ts";
import { getRoulettePool, pickRandomFilm } from "../src/lib/roulette.ts";

function makeFilm(id: string, category: EnrichedFilm["category"]): EnrichedFilm {
  return {
    id,
    name: `Film ${id}`,
    url: "",
    sections: category === "feature" ? ["Premieres"] : ["Episodic"],
    category,
    formats: ["Film", category === "feature" ? "Feature" : "Series"],
    genres: ["Drama"],
    interests: [],
    accessibility: [],
    runtime: 95,
    country: "United States",
    language: "English",
    year: "2027",
    availableOnline: false,
    creatorRole: "Director",
    directors: [],
    cast: [],
    castMembers: [],
    additionalCast: [],
    keyCrew: [],
    shortDescription: "Hidden",
    fullDescription: "Hidden",
    stillImage: "",
    stillImages: [],
    trailer: null,
    directorVibeTrailer: null,
    meetTheArtist: null,
    priorityScore: 50,
    priorityRank: 1,
    priorityBreakdown: { section: 30, pedigree: 10, buzz: 7, readiness: 3 },
  };
}

describe("Blind Roulette candidate selection", () => {
  const catalog = [
    makeFilm("f1", "feature"),
    makeFilm("f2", "feature"),
    makeFilm("f3", "feature"),
    makeFilm("e1", "episodic"),
  ];

  const reviews: Record<string, FilmReview> = {
    f1: { status: "must_see", updatedAt: "2026-12-14T18:00:00.000Z" },
  };

  it("includes only unreviewed feature films by default, optionally expands to non-features, and supports Matinee Pass filtering", () => {
    expect(getRoulettePool(catalog, reviews).map((f) => f.id)).toEqual(["f2", "f3"]);
    expect(getRoulettePool(catalog, reviews, true).map((f) => f.id)).toEqual([
      "f2",
      "f3",
      "e1",
    ]);

    const withMatinee = catalog.map((f) => ({
      ...f,
      hasMatinee: f.id === "f3",
    }));
    expect(
      getRoulettePool(withMatinee, reviews, false, true).map((f) => f.id),
    ).toEqual(["f3"]);
  });

  it("avoids repeating excludeId when alternatives exist and returns null on empty pool", () => {
    const pool = getRoulettePool(catalog, reviews);
    const picked = pickRandomFilm(pool, "f2", () => 0);
    expect(picked?.id).toBe("f3");

    expect(pickRandomFilm([], null)).toBeNull();
  });
});
