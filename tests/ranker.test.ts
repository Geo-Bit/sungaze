import { describe, expect, it } from "vitest";
import type { EnrichedFilm } from "../src/types/film.ts";
import { rankFilms, scoreFilm } from "../scripts/lib/ranker.ts";

function makeBaseFilm(
  overrides: Partial<
    Omit<EnrichedFilm, "priorityScore" | "priorityRank" | "priorityBreakdown">
  > = {},
): Omit<EnrichedFilm, "priorityScore" | "priorityRank" | "priorityBreakdown"> {
  return {
    id: "film-1",
    name: "Sample Film",
    url: "https://festival.sundance.org/program/film/film-1",
    sections: ["Premieres"],
    category: "feature",
    formats: ["Film", "Feature"],
    genres: ["Drama"],
    interests: [],
    accessibility: [],
    runtime: 102,
    country: "United States",
    language: "English",
    year: "2027",
    availableOnline: false,
    creatorRole: "Director",
    directors: [{ name: "Jane Director", previousWorks: [] }],
    cast: [],
    castMembers: [],
    additionalCast: [],
    keyCrew: [],
    shortDescription: "A compelling festival story.",
    fullDescription: "A compelling festival story.",
    stillImage: "https://example.com/still.jpg",
    stillImages: ["https://example.com/still.jpg"],
    trailer: null,
    directorVibeTrailer: null,
    meetTheArtist: null,
    ...overrides,
  };
}

describe("priority ranker", () => {
  it("ranks Premieres and Competitions ahead of Episodic, Shorts, and New Frontier", () => {
    const premiere = makeBaseFilm({ id: "p", name: "Premiere Pick", sections: ["Premieres"], category: "feature" });
    const comp = makeBaseFilm({ id: "c", name: "Comp Pick", sections: ["U.S. Dramatic Competition"], category: "feature" });
    const episodic = makeBaseFilm({ id: "e", name: "Episodic Show", sections: ["Episodic"], category: "episodic" });
    const nf = makeBaseFilm({ id: "n", name: "Immersive Work", sections: ["New Frontier"], category: "new_frontier" });

    const ranked = rankFilms([
      { film: nf },
      { film: episodic },
      { film: comp },
      { film: premiere },
    ]);

    expect(ranked.map((f) => f.id)).toEqual(["p", "c", "e", "n"]);
    expect(ranked.map((f) => f.priorityRank)).toEqual([1, 2, 3, 4]);
  });

  it("boosts films with director history, cast prominence, buzz, and trailers while staying within 0..100", () => {
    const plain = scoreFilm(makeBaseFilm());
    const stacked = scoreFilm(
      makeBaseFilm({
        sections: ["Premieres", "NEXT"],
        directors: [
          {
            name: "Emily Mortimer",
            popularity: 25,
            previousWorks: [
              { title: "The Pursuit of Love", year: "2021" },
              { title: "Doll & Em", year: "2014" },
            ],
          },
        ],
        cast: ["Yura Borisov", "Alison Oliver", "Kelly Macdonald", "Jim Broadbent"],
        trailer: {
          url: "https://www.youtube.com/watch?v=abc123def45",
          embedUrl: "https://www.youtube-nocookie.com/embed/abc123def45?rel=0",
          provider: "youtube",
          source: "tmdb",
        },
      }),
      { tmdbPopularity: 45, castProminence: 28 },
    );

    expect(stacked.score).toBeGreaterThan(plain.score);
    expect(stacked.score).toBeLessThanOrEqual(100);
    expect(plain.score).toBeGreaterThanOrEqual(0);
    expect(stacked.breakdown.readiness).toBe(10);
    expect(plain.breakdown.readiness).toBe(3);
  });

  it("breaks equal-score ties deterministically by feature category then alphabetical title", () => {
    const b = makeBaseFilm({ id: "2", name: "Beta", sections: ["Midnight"] });
    const a = makeBaseFilm({ id: "1", name: "Alpha", sections: ["Midnight"] });
    const ranked = rankFilms([{ film: b }, { film: a }]);
    expect(ranked.map((f) => f.name)).toEqual(["Alpha", "Beta"]);
  });
});
