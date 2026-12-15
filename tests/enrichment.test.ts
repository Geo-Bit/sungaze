import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { NormalizedFilm } from "../scripts/lib/types.ts";
import {
  parseYoutubeInitialData,
  scoreYoutubeCandidate,
} from "../scripts/lib/youtube.ts";
import {
  fetchTmdbDirectorWorks,
  fetchTmdbFilmEnrichment,
} from "../scripts/lib/tmdb.ts";
import { fetchWikidataDirectorWorks } from "../scripts/lib/wikidata.ts";
import { enrichProgram } from "../scripts/enrich.ts";

const sampleFilm: NormalizedFilm = {
  id: "6b12d931",
  name: "Dennis",
  url: "https://festival.sundance.org/program/film/6b12d931",
  sections: ["Premieres"],
  category: "feature",
  formats: ["Film", "Feature"],
  genres: ["Romance", "Fiction"],
  interests: [],
  accessibility: [],
  runtime: 117,
  country: "United Kingdom",
  language: "English",
  year: "2026",
  availableOnline: false,
  creatorRole: "Director",
  creatorNames: ["Emily Mortimer"],
  cast: ["Yura Borisov", "Alison Oliver"],
  additionalCast: [],
  shortDescription: "An English girl falls for a poet in 1990s Moscow.",
  fullDescription: "An English girl falls for a poet in 1990s Moscow.",
  stillImage: "https://example.com/dennis.png",
  rawTrailerUrl: "",
};

describe("YouTube trailer scoring & parsing", () => {
  it("scores genuine Sundance film trailers high and rejects spam/reactions/unrelated movies", () => {
    const good = scoreYoutubeCandidate(
      {
        videoId: "dQw4w9WgXcQ",
        title: "Dennis — Official Trailer | Sundance 2027 | Emily Mortimer",
        channel: "Indie Film Trailers",
      },
      sampleFilm,
    );
    const reaction = scoreYoutubeCandidate(
      {
        videoId: "xxxxxxxxxxx",
        title: "Dennis Trailer Reaction & Review Explained Sundance 2027",
        channel: "Movie Reacts",
      },
      sampleFilm,
    );
    const wrongMovie = scoreYoutubeCandidate(
      {
        videoId: "yyyyyyyyyyy",
        title: "Dennis the Menace (1993) Official Trailer",
        channel: "Classic Trailers",
      },
      sampleFilm,
    );
    const clickbait = scoreYoutubeCandidate(
      {
        videoId: "zzzzzzzzzzz",
        title: "Dennis (2027) First Look | Emily Mortimer | Release Date | CastAndCrew",
        channel: "AI Trailers Hub",
      },
      sampleFilm,
    );

    expect(good).toBeGreaterThanOrEqual(70);
    expect(reaction).toBeLessThan(70);
    expect(wrongMovie).toBeLessThan(70);
    expect(clickbait).toBe(0);
  });

  it("extracts videoRenderer items from ytInitialData HTML", () => {
    const html = `<html><script>var ytInitialData = {"contents":{"twoColumnSearchResultsRenderer":{"primaryContents":{"sectionListRenderer":{"contents":[{"itemSectionRenderer":{"contents":[{"videoRenderer":{"videoId":"abc123XYZ89","title":{"runs":[{"text":"Dennis Official Teaser Sundance 2027"}]},"ownerText":{"runs":[{"text":"Sundance Institute"}]}}}]}}]}}}}};</script></html>`;
    const parsed = parseYoutubeInitialData(html);
    expect(parsed).toEqual([
      {
        videoId: "abc123XYZ89",
        title: "Dennis Official Teaser Sundance 2027",
        channel: "Sundance Institute",
      },
    ]);
  });
});

describe("TMDB & Wikidata enrichment with mocked fetch", () => {
  it("extracts top 3 previous director works before 2027 from TMDB", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/search/person")) {
        return new Response(
          JSON.stringify({
            results: [{ id: 42, name: "Emily Mortimer", popularity: 19.5 }],
          }),
        );
      }
      if (url.includes("/person/42/combined_credits")) {
        return new Response(
          JSON.stringify({
            crew: [
              { job: "Director", title: "Dennis", release_date: "2027-01-22", popularity: 12, vote_count: 10 },
              { job: "Director", name: "The Pursuit of Love", first_air_date: "2021-05-09", popularity: 18, vote_count: 220 },
              { job: "Writer", title: "Not Directed", release_date: "2018-01-01", popularity: 99, vote_count: 500 },
              { job: "Director", name: "Doll & Em", first_air_date: "2014-02-18", popularity: 9, vote_count: 60 },
            ],
          }),
        );
      }
      return new Response("{}", { status: 404 });
    };

    const res = await fetchTmdbDirectorWorks("Emily Mortimer", "test-key", mockFetch);
    expect(res.popularity).toBe(19.5);
    expect(res.previousWorks).toEqual([
      { title: "The Pursuit of Love", year: "2021" },
      { title: "Doll & Em", year: "2014" },
    ]);
  });

  it("extracts official YouTube trailer with nocookie embed from TMDB movie videos", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/search/movie")) {
        return new Response(
          JSON.stringify({
            results: [
              { id: 999, title: "Dennis", release_date: "2026-12-01", popularity: 24.4 },
            ],
          }),
        );
      }
      if (url.includes("/movie/999?")) {
        return new Response(
          JSON.stringify({
            id: 999,
            popularity: 24.4,
            credits: { crew: [{ job: "Director", name: "Emily Mortimer" }] },
            videos: {
              results: [
                { site: "YouTube", type: "Trailer", key: "Z1x2C3v4B5n", name: "Official Trailer", official: true },
              ],
            },
          }),
        );
      }
      return new Response("{}", { status: 404 });
    };

    const res = await fetchTmdbFilmEnrichment(sampleFilm, "test-key", mockFetch);
    expect(res.popularity).toBe(24.4);
    expect(res.trailer).toEqual({
      url: "https://www.youtube.com/watch?v=Z1x2C3v4B5n",
      embedUrl: "https://www.youtube-nocookie.com/embed/Z1x2C3v4B5n?rel=0",
      provider: "youtube",
      title: "Official Trailer",
      source: "tmdb",
    });
  });

  it("handles Wikidata failures gracefully without throwing", async () => {
    const failingFetch: typeof fetch = async () =>
      new Response("error", { status: 500 });
    const works = await fetchWikidataDirectorWorks("Emily Mortimer", failingFetch);
    expect(works).toEqual([]);
  });

  it("runs enrichProgram cleanly in zero-key mode and writes films.json + cache", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sungaze-enrich-"));
    const inputPath = path.join(tmpDir, "program.json");
    const cachePath = path.join(tmpDir, "cache.json");
    const outputPath = path.join(tmpDir, "films.json");

    fs.writeFileSync(
      inputPath,
      JSON.stringify({
        count: 2,
        films: [
          {
            id: "fake1",
            name: "Fake Premiere 1",
            url: "",
            sections: ["Premieres"],
            formats: ["Film", "Feature"],
            genres: [],
            interests: [],
            accessibility: [],
            runtime: 120,
            country: "US",
            language: "English",
            year: "2027",
            director: "Vivaldi",
            cast: "",
            additionalCast: "",
            credits: {},
            shortDescription: "Fake",
            description: "Fake",
            stillImage: "",
            trailerUrl: "",
          },
          {
            id: "real1",
            name: "Dennis",
            url: "https://festival.sundance.org/program/film/real1",
            sections: ["Premieres"],
            formats: ["Film", "Feature"],
            genres: ["Romance"],
            interests: [],
            accessibility: [],
            runtime: 117,
            country: "UK",
            language: "English",
            year: "2026",
            director: "Emily  Mortimer",
            cast: "Yura Borisov",
            additionalCast: "",
            credits: {},
            shortDescription: "An awkward English girl falls for a poet.",
            description: "An awkward English girl falls for a poet.",
            stillImage: "https://example.com/dennis.png",
            trailerUrl: "",
          },
        ],
      }),
    );

    const program = await enrichProgram({
      inputPath,
      cachePath,
      outputPath,
      tmdbApiKey: "",
      skipNetwork: true,
    });

    expect(program.sourceStats.rawCount).toBe(2);
    expect(program.sourceStats.filteredCount).toBe(1);
    expect(program.sourceStats.tmdbEnabled).toBe(false);
    expect(program.films[0].name).toBe("Dennis");
    expect(program.films[0].directors[0].name).toBe("Emily Mortimer");
    expect(program.films[0].priorityRank).toBe(1);
    expect(fs.existsSync(outputPath)).toBe(true);
    expect(fs.existsSync(cachePath)).toBe(true);
  });
});
