import fs from "node:fs";
import type { ScreeningSlot, TrailerInfo } from "../../src/types/film.ts";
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

const EVENTIVE_SITE_URL = "https://sundance-film-festival-2027.eventive.org";
const EVENTIVE_API_BASE = "https://api.eventive.org";

export interface EventiveConfig {
  bucket: string;
  apiKey: string;
}

export interface EventiveFilmRecord {
  id?: string;
  name?: string;
  trailer_url?: string;
  still_image?: string;
  cover_image?: string;
  still_images?: string[];
}

export interface EventiveEventRecord {
  start_time?: string;
  is_virtual?: boolean;
  venue?: { name?: string };
  tags?: Array<{ name?: string } | string>;
  films?: Array<{ id?: string } | string>;
}

function getBoulderDateParts(isoTime: string): {
  dateStr: string;
  dayLabel: string;
  timeLabel: string;
  hour24: number;
  label: string;
} | null {
  const dt = new Date(isoTime);
  if (Number.isNaN(dt.getTime())) return null;

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Denver",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(dt);

  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  const dateStr = `${map.year}-${map.month}-${map.day}`;
  const hour24 = Number(map.hour) % 24;

  const dayLabel = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(dt);

  const timeLabel = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    hour: "numeric",
    minute: "2-digit",
  }).format(dt);

  return { dateStr, dayLabel, timeLabel, hour24, label: `${dayLabel}, ${timeLabel}` };
}

/**
 * Sundance 2027 official Matinee Ticket Package rule:
 * In-person public screenings before 5:00 PM MT from Jan 25 to Jan 29, 2027.
 */
export function isBoulderMatineeScreening(isoTime: string): boolean {
  const parts = getBoulderDateParts(isoTime);
  if (!parts) return false;
  return (
    parts.dateStr >= "2027-01-25" &&
    parts.dateStr <= "2027-01-29" &&
    parts.hour24 >= 8 &&
    parts.hour24 < 17
  );
}

export function isPublicInPersonScreening(event: EventiveEventRecord): boolean {
  if (event.is_virtual) return false;
  if (!event.start_time || !event.start_time.startsWith("2027-01")) return false;
  const tagNames = (event.tags ?? []).map((t) =>
    (typeof t === "string" ? t : t.name ?? "").toLowerCase(),
  );
  if (
    tagNames.some((n) =>
      /press|industry|online|viewing room|private|invite/.test(n),
    )
  ) {
    return false;
  }
  return true;
}

export async function discoverEventiveConfig(
  fetchImpl: typeof fetch = fetch,
): Promise<EventiveConfig | null> {
  try {
    const htmlRes = await fetchImpl(`${EVENTIVE_SITE_URL}/films`, {
      headers: { "User-Agent": "Sungaze/1.0 (Sundance 2027 Explorer)" },
      signal: AbortSignal.timeout(8000),
    });
    if (!htmlRes.ok) return null;
    const html = await htmlRes.text();
    const tenantPath = html.match(
      /src="(\/sundance-film-festival-2027\.[^"]+\.js)"/,
    )?.[1];
    if (!tenantPath) return null;

    const tenantRes = await fetchImpl(`${EVENTIVE_SITE_URL}${tenantPath}`, {
      headers: { "User-Agent": "Sungaze/1.0 (Sundance 2027 Explorer)" },
      signal: AbortSignal.timeout(8000),
    });
    if (!tenantRes.ok) return null;
    const tenantJs = await tenantRes.text();
    const bucket = tenantJs.match(/"?event_bucket"?\s*:\s*"([a-f0-9]{24})"/)?.[1];
    const apiKey = tenantJs.match(/"?api_key"?\s*:\s*"([a-f0-9]{20,})"/)?.[1];
    if (!bucket || !apiKey) return null;
    return { bucket, apiKey };
  } catch {
    return null;
  }
}

export function mergeEventiveData(
  fallbackFilms: RawFilm[],
  evFilms: EventiveFilmRecord[],
  evEvents: EventiveEventRecord[],
): { films: RawFilm[]; updatedAny: boolean } {
  const evFilmById = new Map<string, EventiveFilmRecord>();
  for (const item of evFilms) {
    if (item.id) evFilmById.set(item.id, item);
  }

  // Group public in-person Jan 2027 Boulder screenings per film ID
  const screeningsByFilm = new Map<
    string,
    Array<{ iso: string; label: string; slot: ScreeningSlot }>
  >();

  for (const ev of evEvents) {
    if (!isPublicInPersonScreening(ev) || !ev.start_time) continue;
    const parts = getBoulderDateParts(ev.start_time);
    if (!parts) continue;
    const venueName = ev.venue?.name?.trim() || undefined;
    const isMatineePass = isBoulderMatineeScreening(ev.start_time);
    const slot: ScreeningSlot = {
      date: parts.dateStr,
      dayLabel: parts.dayLabel,
      timeLabel: parts.timeLabel,
      hour: parts.hour24,
      ...(venueName ? { venue: venueName } : {}),
      isMatineePass,
    };
    const entry = {
      iso: ev.start_time,
      label: `${parts.label}${venueName ? ` · ${venueName}` : ""}`,
      slot,
    };

    for (const ref of ev.films ?? []) {
      const fid = typeof ref === "string" ? ref : ref.id ?? "";
      if (!fid) continue;
      const list = screeningsByFilm.get(fid) ?? [];
      list.push(entry);
      screeningsByFilm.set(fid, list);
    }
  }

  let updatedAny = false;
  const merged = fallbackFilms.map((film) => {
    const live = evFilmById.get(film.id);
    const liveTrailer = (live?.trailer_url ?? "").trim();

    const extraStillSet = new Set<string>(
      [film.stillImage, ...(film.stillImages ?? [])].filter(Boolean),
    );
    for (const candidateStill of [
      live?.still_image,
      ...(live?.still_images ?? []),
    ]) {
      if (candidateStill && candidateStill.trim()) {
        extraStillSet.add(candidateStill.trim());
      }
    }
    const stillImages = Array.from(extraStillSet);

    const filmScreenings = (screeningsByFilm.get(film.id) ?? []).sort((a, b) =>
      a.iso.localeCompare(b.iso),
    );

    // Deduplicate identical date+time+venue slots
    const seenSlots = new Set<string>();
    const uniqueScreenings = filmScreenings.filter((s) => {
      const k = `${s.slot.date}|${s.slot.timeLabel}|${s.slot.venue ?? ""}`;
      if (seenSlots.has(k)) return false;
      seenSlots.add(k);
      return true;
    });

    const screeningSlots = uniqueScreenings.map((s) => s.slot);
    const matineeLabels = uniqueScreenings
      .filter((s) => s.slot.isMatineePass)
      .map((s) => s.label);
    const hasMatinee =
      uniqueScreenings.length > 0 ? matineeLabels.length > 0 : film.hasMatinee;
    const screenings =
      matineeLabels.length > 0
        ? matineeLabels
        : uniqueScreenings.length > 0
          ? uniqueScreenings.slice(0, 4).map((s) => s.label)
          : film.screenings;

    if (liveTrailer || uniqueScreenings.length > 0 || stillImages.length > 1) {
      updatedAny = true;
    }

    return {
      ...film,
      trailerUrl: liveTrailer || film.trailerUrl,
      stillImages,
      ...(screenings?.length ? { screenings } : {}),
      ...(screeningSlots.length ? { screeningSlots } : {}),
      ...(hasMatinee !== undefined ? { hasMatinee } : {}),
    };
  });

  return { films: merged, updatedAny };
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

  try {
    const config = await discoverEventiveConfig(fetchImpl);
    if (!config) {
      return { films: fallbackFilms, refreshedLive: false };
    }

    const [filmsRes, eventsRes] = await Promise.all([
      fetchImpl(
        `${EVENTIVE_API_BASE}/event_buckets/${config.bucket}/films?api_key=${config.apiKey}`,
        {
          headers: { Accept: "application/json", "User-Agent": "Sungaze/1.0" },
          signal: AbortSignal.timeout(12000),
        },
      ),
      fetchImpl(
        `${EVENTIVE_API_BASE}/event_buckets/${config.bucket}/events?api_key=${config.apiKey}`,
        {
          headers: { Accept: "application/json", "User-Agent": "Sungaze/1.0" },
          signal: AbortSignal.timeout(15000),
        },
      ),
    ]);

    if (!filmsRes.ok) {
      return { films: fallbackFilms, refreshedLive: false };
    }

    const filmsJson = (await filmsRes.json()) as { films?: EventiveFilmRecord[] };
    const evFilms = Array.isArray(filmsJson.films) ? filmsJson.films : [];
    if (evFilms.length < 50) {
      return { films: fallbackFilms, refreshedLive: false };
    }

    let evEvents: EventiveEventRecord[] = [];
    if (eventsRes.ok) {
      const eventsJson = (await eventsRes.json()) as {
        events?: EventiveEventRecord[];
      };
      evEvents = Array.isArray(eventsJson.events) ? eventsJson.events : [];
    }

    const { films, updatedAny } = mergeEventiveData(
      fallbackFilms,
      evFilms,
      evEvents,
    );
    return { films, refreshedLive: updatedAny };
  } catch {
    return { films: fallbackFilms, refreshedLive: false };
  }
}
