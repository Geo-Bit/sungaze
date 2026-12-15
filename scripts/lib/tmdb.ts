import type { DirectorWork, TrailerInfo } from "../../src/types/film.ts";
import type { NormalizedFilm } from "./types.ts";

const TMDB_BASE = "https://api.themoviedb.org/3";

function buildTmdbRequest(
  endpoint: string,
  params: Record<string, string>,
  apiKey: string,
): { url: string; headers: Record<string, string> } {
  const search = new URLSearchParams(params);
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (apiKey.startsWith("eyJ") && apiKey.length > 60) {
    headers.Authorization = `Bearer ${apiKey}`;
  } else {
    search.set("api_key", apiKey);
  }
  return {
    url: `${TMDB_BASE}${endpoint}?${search.toString()}`,
    headers,
  };
}

async function tmdbGet<T>(
  endpoint: string,
  params: Record<string, string>,
  apiKey: string,
  fetchImpl: typeof fetch,
): Promise<T | null> {
  try {
    const { url, headers } = buildTmdbRequest(endpoint, params, apiKey);
    const res = await fetchImpl(url, {
      headers,
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function normalizeTitleKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export async function fetchTmdbDirectorWorks(
  name: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ previousWorks: DirectorWork[]; popularity: number }> {
  const searchData = await tmdbGet<{
    results?: Array<{ id: number; name: string; popularity?: number }>;
  }>("/search/person", { query: name }, apiKey, fetchImpl);

  const match = searchData?.results?.[0];
  if (!match) {
    return { previousWorks: [], popularity: 0 };
  }

  const credits = await tmdbGet<{
    crew?: Array<{
      job?: string;
      title?: string;
      name?: string;
      release_date?: string;
      first_air_date?: string;
      popularity?: number;
      vote_count?: number;
    }>;
  }>(`/person/${match.id}/combined_credits`, {}, apiKey, fetchImpl);

  const directed = (credits?.crew ?? [])
    .filter((c) => {
      const job = (c.job ?? "").toLowerCase();
      return job === "director" || job === "creator" || job === "series director";
    })
    .map((c) => {
      const title = (c.title ?? c.name ?? "").trim();
      const date = c.release_date ?? c.first_air_date ?? "";
      const year = date.slice(0, 4);
      const yearNum = Number(year);
      const prominence = (c.vote_count ?? 0) * 1.5 + (c.popularity ?? 0) * 3;
      return { title, year: year || undefined, yearNum, prominence };
    })
    .filter((c) => c.title.length > 0 && (!c.yearNum || c.yearNum < 2027));

  directed.sort((a, b) => b.prominence - a.prominence);

  const seen = new Set<string>();
  const previousWorks: DirectorWork[] = [];
  for (const work of directed) {
    const key = normalizeTitleKey(work.title);
    if (seen.has(key)) continue;
    seen.add(key);
    previousWorks.push({
      title: work.title,
      ...(work.year ? { year: work.year } : {}),
    });
    if (previousWorks.length >= 3) break;
  }

  return {
    previousWorks,
    popularity: Number(match.popularity ?? 0),
  };
}

export async function fetchTmdbCastPopularity(
  name: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<number> {
  const searchData = await tmdbGet<{
    results?: Array<{ name: string; popularity?: number }>;
  }>("/search/person", { query: name }, apiKey, fetchImpl);
  return Number(searchData?.results?.[0]?.popularity ?? 0);
}

export async function fetchTmdbFilmEnrichment(
  film: NormalizedFilm,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ trailer: TrailerInfo | null; popularity: number }> {
  const isSeries = film.category === "episodic";
  const searchEndpoint = isSeries ? "/search/tv" : "/search/movie";
  const detailPrefix = isSeries ? "/tv" : "/movie";

  const searchData = await tmdbGet<{
    results?: Array<{
      id: number;
      title?: string;
      name?: string;
      release_date?: string;
      first_air_date?: string;
      popularity?: number;
    }>;
  }>(searchEndpoint, { query: film.name }, apiKey, fetchImpl);

  const candidates = searchData?.results ?? [];
  const targetTitle = normalizeTitleKey(film.name);

  const candidate = candidates.find((c) => {
    const title = normalizeTitleKey(c.title ?? c.name ?? "");
    const year = Number((c.release_date ?? c.first_air_date ?? "").slice(0, 4));
    const titleMatches =
      title === targetTitle ||
      (targetTitle.length >= 6 && title.includes(targetTitle));
    const yearOk = !year || year >= 2025;
    return titleMatches && yearOk;
  });

  if (!candidate) {
    return { trailer: null, popularity: 0 };
  }

  const detail = await tmdbGet<{
    popularity?: number;
    credits?: {
      crew?: Array<{ job?: string; name?: string }>;
    };
    videos?: {
      results?: Array<{
        site?: string;
        type?: string;
        key?: string;
        name?: string;
        official?: boolean;
      }>;
    };
  }>(
    `${detailPrefix}/${candidate.id}`,
    { append_to_response: "videos,credits" },
    apiKey,
    fetchImpl,
  );

  if (!detail) {
    return { trailer: null, popularity: Number(candidate.popularity ?? 0) };
  }

  // If TMDB lists directors and our film has directors, verify at least one surname overlaps when possible
  const tmdbCrew = (detail.credits?.crew ?? []).map((c) =>
    (c.name ?? "").toLowerCase(),
  );
  if (film.creatorNames.length > 0 && tmdbCrew.length > 0) {
    const surnames = film.creatorNames
      .map((n) => n.split(/\s+/).at(-1)?.toLowerCase() ?? "")
      .filter((s) => s.length >= 3);
    const hasMatch = surnames.some((s) => tmdbCrew.some((crew) => crew.includes(s)));
    const year = Number(
      (candidate.release_date ?? candidate.first_air_date ?? "").slice(0, 4),
    );
    if (!hasMatch && year && year < 2026) {
      return { trailer: null, popularity: 0 };
    }
  }

  const videos = (detail.videos?.results ?? []).filter((v) => {
    const type = (v.type ?? "").toLowerCase();
    return (
      Boolean(v.key) &&
      (type === "trailer" || type === "teaser" || type === "clip") &&
      (v.site === "YouTube" || v.site === "Vimeo")
    );
  });

  videos.sort((a, b) => {
    const score = (v: typeof a) =>
      (v.type === "Trailer" ? 10 : v.type === "Teaser" ? 6 : 2) +
      (v.official ? 5 : 0) +
      (v.site === "YouTube" ? 2 : 0);
    return score(b) - score(a);
  });

  const best = videos[0];
  let trailer: TrailerInfo | null = null;
  if (best?.key) {
    if (best.site === "YouTube") {
      trailer = {
        url: `https://www.youtube.com/watch?v=${best.key}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${best.key}?rel=0`,
        provider: "youtube",
        title: best.name,
        source: "tmdb",
      };
    } else if (best.site === "Vimeo") {
      trailer = {
        url: `https://vimeo.com/${best.key}`,
        embedUrl: `https://player.vimeo.com/video/${best.key}`,
        provider: "vimeo",
        title: best.name,
        source: "tmdb",
      };
    }
  }

  return {
    trailer,
    popularity: Number(detail.popularity ?? candidate.popularity ?? 0),
  };
}
