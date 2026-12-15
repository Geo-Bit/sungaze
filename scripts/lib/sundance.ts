import fs from "node:fs";
import type { TrailerInfo } from "../../src/types/film.ts";
import type { RawFilm, RawProgramFile } from "./types.ts";

export function parseTrailerUrl(
  rawUrl: string,
  source: TrailerInfo["source"],
  title?: string,
): TrailerInfo | null {
  const url = rawUrl.trim();
  if (!url) return null;

  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/,
  );
  if (ytMatch) {
    const videoId = ytMatch[1];
    return {
      url: `https://www.youtube.com/watch?v=${videoId}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`,
      provider: "youtube",
      title,
      source,
    };
  }

  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeoMatch) {
    const vimeoId = vimeoMatch[1];
    return {
      url: `https://vimeo.com/${vimeoId}`,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
      provider: "vimeo",
      title,
      source,
    };
  }

  if (/^https?:\/\/.+\.(mp4|webm)(\?.*)?$/i.test(url)) {
    return {
      url,
      embedUrl: url,
      provider: "direct",
      title,
      source,
    };
  }

  return null;
}

function isMatineeTime(timeStr: string): boolean {
  const m = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return false;
  let hour = Number(m[1]);
  const meridiem = m[3]?.toUpperCase();
  if (meridiem === "PM" && hour < 12) hour += 12;
  if (meridiem === "AM" && hour === 12) hour = 0;
  return hour >= 8 && hour < 17;
}

export async function fetchSundanceProgram(
  fallbackPath: string,
  options: { skipNetwork?: boolean; fetchImpl?: typeof fetch } = {},
): Promise<{ films: RawFilm[]; refreshedLive: boolean }> {
  const rawFile = JSON.parse(
    fs.readFileSync(fallbackPath, "utf8"),
  ) as RawProgramFile;
  const fallbackFilms = Array.isArray(rawFile.films) ? rawFile.films : [];

  if (options.skipNetwork) {
    return { films: fallbackFilms, refreshedLive: false };
  }

  const fetchImpl = options.fetchImpl ?? fetch;

  // Attempt lightweight live refresh of newly published trailers/screenings from Sundance API
  try {
    const res = await fetchImpl(
      "https://api.sff.sundance.org/api/v1/films?limit=250",
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "Sungaze/1.0 (Sundance 2027 Explorer)",
        },
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) {
      return { films: fallbackFilms, refreshedLive: false };
    }
    const payload = (await res.json()) as {
      data?: Array<Record<string, unknown>>;
      films?: Array<Record<string, unknown>>;
    };
    const liveList = payload.data ?? payload.films;
    if (!Array.isArray(liveList) || liveList.length < 50) {
      return { films: fallbackFilms, refreshedLive: false };
    }

    const byId = new Map<string, Record<string, unknown>>();
    for (const item of liveList) {
      const id = String(item._id ?? item.id ?? "");
      if (id) byId.set(id, item);
    }

    let updatedAny = false;
    const merged = fallbackFilms.map((film) => {
      const live = byId.get(film.id);
      if (!live) return film;
      const liveTrailer = String(
        live.trailerUrl ?? live.trailer_url ?? live.trailer ?? "",
      ).trim();
      const rawScreenings = Array.isArray(live.screenings)
        ? (live.screenings as Array<Record<string, unknown>>)
            .map((s) => String(s.startTime ?? s.start_time ?? s.time ?? ""))
            .filter(Boolean)
        : undefined;
      const hasMatinee = rawScreenings?.length
        ? rawScreenings.some((t) => isMatineeTime(t))
        : film.hasMatinee;

      if (liveTrailer || rawScreenings?.length) {
        updatedAny = true;
      }
      return {
        ...film,
        trailerUrl: liveTrailer || film.trailerUrl,
        screenings: rawScreenings?.length ? rawScreenings : film.screenings,
        hasMatinee,
      };
    });

    return { films: merged, refreshedLive: updatedAny };
  } catch {
    return { films: fallbackFilms, refreshedLive: false };
  }
}
