import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  DirectorProfile,
  EnrichedProgram,
  TrailerInfo,
} from "../src/types/film.ts";
import { normalizeProgram } from "./lib/normalize.ts";
import { rankFilms, type RankingSignals, type UnrankedFilm } from "./lib/ranker.ts";
import { fetchSundanceProgram, parseTrailerUrl } from "./lib/sundance.ts";
import {
  fetchTmdbCastPopularity,
  fetchTmdbDirectorWorks,
  fetchTmdbFilmEnrichment,
} from "./lib/tmdb.ts";
import type { EnrichmentCache, NormalizedFilm } from "./lib/types.ts";
import { fetchWikidataDirectorWorks } from "./lib/wikidata.ts";
import { searchYoutubeTrailer } from "./lib/youtube.ts";

const PERSON_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const TRAILER_RECHECK_MS = 20 * 60 * 60 * 1000;

export interface EnrichOptions {
  inputPath?: string;
  cachePath?: string;
  outputPath?: string;
  tmdbApiKey?: string;
  skipNetwork?: boolean;
  concurrency?: number;
  fetchImpl?: typeof fetch;
}

function loadCache(cachePath: string): EnrichmentCache {
  try {
    if (fs.existsSync(cachePath)) {
      const parsed = JSON.parse(
        fs.readFileSync(cachePath, "utf8"),
      ) as Partial<EnrichmentCache>;
      if (parsed.version === 1) {
        return {
          version: 1,
          people: parsed.people ?? {},
          cast: parsed.cast ?? {},
          films: parsed.films ?? {},
        };
      }
    }
  } catch {
    // Fall back to fresh cache if corrupted
  }
  return { version: 1, people: {}, cast: {}, films: {} };
}

function isFresh(isoDate: string | undefined, ttlMs: number): boolean {
  if (!isoDate) return false;
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts < ttlMs;
}

async function runPool<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
}

export async function enrichProgram(
  options: EnrichOptions = {},
): Promise<EnrichedProgram> {
  const rootDir = process.cwd();
  const inputPath = options.inputPath ?? path.join(rootDir, "data/program.json");
  const cachePath =
    options.cachePath ?? path.join(rootDir, "data/enrichment-cache.json");
  const outputPath =
    options.outputPath ?? path.join(rootDir, "public/data/films.json");
  const tmdbApiKey = (options.tmdbApiKey ?? process.env.TMDB_API_KEY ?? "").trim();
  const skipNetwork = options.skipNetwork ?? false;
  const concurrency = options.concurrency ?? 4;
  const fetchImpl = options.fetchImpl ?? fetch;

  const { films: rawFilms, refreshedLive } = await fetchSundanceProgram(inputPath, {
    skipNetwork,
    fetchImpl,
  });
  const normalizedFilms = normalizeProgram(rawFilms);
  const cache = loadCache(cachePath);
  const nowIso = new Date().toISOString();

  // 1. Resolve unique directors/creators (TMDB primary, Wikidata fallback)
  const uniqueDirectors = Array.from(
    new Set(normalizedFilms.flatMap((f) => f.creatorNames)),
  );

  if (!skipNetwork) {
    await runPool(uniqueDirectors, concurrency, async (name) => {
      const key = name.toLowerCase();
      const cached = cache.people[key];
      const needsTmdbUpgrade =
        Boolean(tmdbApiKey) && cached?.source !== "tmdb";
      if (cached && isFresh(cached.checkedAt, PERSON_CACHE_TTL_MS) && !needsTmdbUpgrade) {
        return;
      }

      if (tmdbApiKey) {
        const tmdb = await fetchTmdbDirectorWorks(name, tmdbApiKey, fetchImpl);
        if (tmdb.previousWorks.length > 0 || tmdb.popularity > 0) {
          cache.people[key] = {
            previousWorks: tmdb.previousWorks,
            popularity: tmdb.popularity,
            source: "tmdb",
            checkedAt: nowIso,
          };
          return;
        }
      }

      const wikiWorks = await fetchWikidataDirectorWorks(name, fetchImpl);
      if (wikiWorks.length > 0 || !cached) {
        cache.people[key] = {
          previousWorks: wikiWorks.length > 0 ? wikiWorks : cached?.previousWorks ?? [],
          popularity: cached?.popularity ?? 0,
          source: wikiWorks.length > 0 ? "wikidata" : cached?.source ?? "none",
          checkedAt: nowIso,
        };
      }
    });
  }

  // 2. Resolve top-billed cast prominence when TMDB is enabled
  if (!skipNetwork && tmdbApiKey) {
    const uniqueCast = Array.from(
      new Set(normalizedFilms.flatMap((f) => f.cast.slice(0, 3))),
    );
    await runPool(uniqueCast, concurrency, async (actorName) => {
      const key = actorName.toLowerCase();
      const cached = cache.cast[key];
      if (cached && isFresh(cached.checkedAt, PERSON_CACHE_TTL_MS)) return;
      const popularity = await fetchTmdbCastPopularity(
        actorName,
        tmdbApiKey,
        fetchImpl,
      );
      cache.cast[key] = { popularity, checkedAt: nowIso };
    });
  }

  // 3. Resolve trailers & film buzz per film
  const resolveFilm = async (
    film: NormalizedFilm,
  ): Promise<{ film: UnrankedFilm; signals: RankingSignals }> => {
    const cachedFilm = cache.films[film.id];
    let trailer: TrailerInfo | null =
      parseTrailerUrl(film.rawTrailerUrl, "sundance") ??
      cachedFilm?.trailer ??
      null;
    let tmdbPopularity = cachedFilm?.tmdbPopularity ?? 0;

    if (!skipNetwork) {
      const needsTmdbCheck =
        Boolean(tmdbApiKey) &&
        (!cachedFilm?.tmdbCheckedAt ||
          !isFresh(cachedFilm.tmdbCheckedAt, TRAILER_RECHECK_MS));

      if (needsTmdbCheck) {
        const tmdbFilm = await fetchTmdbFilmEnrichment(film, tmdbApiKey, fetchImpl);
        if (tmdbFilm.popularity > 0) {
          tmdbPopularity = tmdbFilm.popularity;
        }
        if (tmdbFilm.trailer && (!trailer || trailer.source === "youtube")) {
          trailer = tmdbFilm.trailer;
        }
      }

      const shouldSearchYoutube =
        !trailer &&
        (!cachedFilm?.trailerCheckedAt ||
          !isFresh(cachedFilm.trailerCheckedAt, TRAILER_RECHECK_MS));

      if (shouldSearchYoutube) {
        const ytTrailer = await searchYoutubeTrailer(film, fetchImpl);
        if (ytTrailer) {
          trailer = ytTrailer;
        }
      }

      cache.films[film.id] = {
        trailer,
        tmdbPopularity,
        trailerCheckedAt: nowIso,
        ...(tmdbApiKey ? { tmdbCheckedAt: nowIso } : cachedFilm?.tmdbCheckedAt ? { tmdbCheckedAt: cachedFilm.tmdbCheckedAt } : {}),
      };
    }

    const selfTitleKey = film.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const directors: DirectorProfile[] = film.creatorNames.map((name) => {
      const entry = cache.people[name.toLowerCase()];
      const previousWorks = (entry?.previousWorks ?? []).filter(
        (w) => w.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() !== selfTitleKey,
      );
      return {
        name,
        previousWorks,
        ...(entry?.popularity ? { popularity: entry.popularity } : {}),
      };
    });

    const castProminence = film.cast.slice(0, 3).reduce((max, actor) => {
      const pop = cache.cast[actor.toLowerCase()]?.popularity ?? 0;
      return Math.max(max, pop);
    }, 0);

    const unranked: UnrankedFilm = {
      id: film.id,
      name: film.name,
      url: film.url,
      sections: film.sections,
      category: film.category,
      formats: film.formats,
      genres: film.genres,
      interests: film.interests,
      accessibility: film.accessibility,
      runtime: film.runtime,
      country: film.country,
      language: film.language,
      year: film.year,
      availableOnline: film.availableOnline,
      ...(film.hasMatinee !== undefined ? { hasMatinee: film.hasMatinee } : {}),
      ...(film.screenings?.length ? { screenings: film.screenings } : {}),
      creatorRole: film.creatorRole,
      directors,
      cast: film.cast,
      additionalCast: film.additionalCast,
      shortDescription: film.shortDescription,
      fullDescription: film.fullDescription,
      stillImage: film.stillImage,
      trailer,
    };

    return {
      film: unranked,
      signals: { tmdbPopularity, castProminence },
    };
  };

  const resolved: Array<{ film: UnrankedFilm; signals: RankingSignals }> = new Array(
    normalizedFilms.length,
  );
  // Keep YouTube/TMDB film lookup concurrency modest to prevent rate-limiting
  await runPool(normalizedFilms, Math.min(concurrency, 2), async (film, idx) => {
    resolved[idx] = await resolveFilm(film);
  });

  const rankedFilms = rankFilms(resolved);
  const withTrailer = rankedFilms.filter((f) => Boolean(f.trailer)).length;
  const withDirectorHistory = rankedFilms.filter((f) =>
    f.directors.some((d) => d.previousWorks.length > 0),
  ).length;

  const program: EnrichedProgram = {
    generatedAt: nowIso,
    festival: "Sundance 2027",
    sourceStats: {
      rawCount: rawFilms.length,
      filteredCount: rankedFilms.length,
      withTrailer,
      withDirectorHistory,
      tmdbEnabled: Boolean(tmdbApiKey),
    },
    films: rankedFilms,
  };

  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, `${JSON.stringify(cache, null, 2)}\n`, "utf8");

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(program, null, 2)}\n`, "utf8");

  if (!skipNetwork) {
    console.log(
      `[sungaze:enrich] ${rankedFilms.length} films ranked (${withTrailer} trailers, ${withDirectorHistory} with director credits, liveSundance=${refreshedLive}, tmdb=${Boolean(tmdbApiKey)})`,
    );
  }

  return program;
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isCli) {
  enrichProgram().catch((err) => {
    console.error("[sungaze:enrich] Fatal error:", err);
    process.exitCode = 1;
  });
}
