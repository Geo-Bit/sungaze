import type {
  CreatorRole,
  FilmCategory,
  KeyCrewCredit,
} from "../../src/types/film.ts";
import type { NormalizedFilm, RawFilm } from "./types.ts";

const PLACEHOLDER_TITLE_RE = /\bfake\b|\btest[a-z]{2,}\b/i;
const PLACEHOLDER_CREDIT_RE =
  /\bqa\b|bob showrunner|tmnt producer|voldamort|jk\s+ruling/i;

const BOILERPLATE_LINES = [
  /^\s*This film contains mature content.*$/gim,
  /^\s*Available online for public\.?\s*$/gim,
];

export function cleanText(value: string | undefined): string {
  if (!value) return "";
  return value.replace(/[ \t]+/g, " ").replace(/\r\n/g, "\n").trim();
}

export function splitNames(value: string | undefined): string[] {
  const cleaned = cleanText(value);
  if (!cleaned) return [];
  return cleaned
    .split(",")
    .map((part) => cleanText(part))
    .filter((part) => part.length > 0 && part.toLowerCase() !== "n/a");
}

export function isPlaceholderFilm(raw: RawFilm): boolean {
  const name = cleanText(raw.name);
  if (PLACEHOLDER_TITLE_RE.test(name)) return true;

  const creditsText = Object.values(raw.credits ?? {}).join(" ") + " " + cleanText(raw.director);
  if (PLACEHOLDER_CREDIT_RE.test(creditsText)) return true;

  const hasStill = cleanText(raw.stillImage).length > 0;
  const shortDesc = cleanText(raw.shortDescription);
  if (!hasStill && (raw.runtime === 0 || shortDesc.length < 25)) {
    return true;
  }

  return false;
}

function stripBoilerplate(text: string): string {
  let out = cleanText(text);
  for (const pattern of BOILERPLATE_LINES) {
    out = out.replace(pattern, "");
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

function resolveCreators(raw: RawFilm): {
  creatorRole: CreatorRole;
  creatorNames: string[];
} {
  const direct = splitNames(raw.director);
  if (direct.length > 0) {
    return { creatorRole: "Director", creatorNames: direct };
  }

  const credits = raw.credits ?? {};
  const entries = Object.entries(credits);
  const findCredit = (patterns: RegExp[]): string[] => {
    for (const pat of patterns) {
      const hit = entries.find(([key]) => pat.test(key));
      if (hit) {
        const names = splitNames(hit[1]);
        if (names.length > 0) return names;
      }
    }
    return [];
  };

  const creators = findCredit([/^co-?creators?$/i, /^creator$/i, /^showrunners?$/i]);
  if (creators.length > 0) {
    return { creatorRole: "Creator", creatorNames: creators };
  }

  const artists = findCredit([/^lead artists?$/i, /^artist$/i]);
  if (artists.length > 0) {
    return { creatorRole: "Lead Artist", creatorNames: artists };
  }

  return { creatorRole: "Director", creatorNames: [] };
}

function classifyCategory(
  rawSections: string[],
  formats: string[],
): FilmCategory {
  if (rawSections.length === 0) {
    return "new_frontier";
  }
  if (
    rawSections.some((s) => s.toLowerCase() === "episodic") ||
    formats.some((f) => f.toLowerCase() === "series")
  ) {
    return "episodic";
  }
  if (
    rawSections.some((s) => s.toLowerCase().includes("short")) ||
    (formats.some((f) => f.toLowerCase() === "shorts") &&
      !formats.some((f) => f.toLowerCase() === "feature"))
  ) {
    return "shorts";
  }
  return "feature";
}

function cleanStringList(items: string[] | undefined): string[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const cleaned = cleanText(item);
    if (!cleaned || cleaned.toLowerCase() === "n/a") continue;
    if (!seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  }
  return out;
}

function extractKeyCrew(
  credits: Record<string, string> | undefined,
  creatorNames: string[],
): KeyCrewCredit[] {
  if (!credits) return [];
  const entries = Object.entries(credits);
  const creatorSet = new Set(creatorNames.map((n) => n.toLowerCase()));

  const findNames = (patterns: RegExp[], limit: number, excludeCreators = false): string[] => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const [key, val] of entries) {
      if (!patterns.some((p) => p.test(key.trim()))) continue;
      for (const name of splitNames(val)) {
        const lower = name.toLowerCase();
        if (excludeCreators && creatorSet.has(lower)) continue;
        if (!seen.has(lower)) {
          seen.add(lower);
          out.push(name);
          if (out.length >= limit) return out;
        }
      }
    }
    return out;
  };

  const crew: KeyCrewCredit[] = [];

  const companies = findNames(
    [/^companies$/i, /^production\s+compan(y|ies)$/i, /^studio$/i],
    3,
  );
  if (companies.length > 0) {
    crew.push({ role: "Studio", names: companies, highlight: true });
  }

  const execProducers = findNames([/^executive\s+producers?$/i], 3, true);
  if (execProducers.length > 0) {
    crew.push({
      role: execProducers.length === 1 ? "Exec. Producer" : "Exec. Producers",
      names: execProducers,
      highlight: true,
    });
  } else {
    const producers = findNames([/^producers?$/i, /^produced\s+by$/i], 3, true);
    if (producers.length > 0) {
      crew.push({
        role: producers.length === 1 ? "Producer" : "Producers",
        names: producers,
        highlight: companies.length === 0,
      });
    }
  }

  const dop = findNames(
    [/^director\s+of\s+photography$/i, /^cinematograph(er|y)$/i],
    2,
  );
  if (dop.length > 0) {
    crew.push({ role: "Cinematography", names: dop });
  }

  const music = findNames(
    [/^composers?$/i, /^(original\s+)?music(\s+by)?$/i],
    2,
  );
  if (music.length > 0) {
    crew.push({ role: "Music", names: music });
  }

  const writers = findNames([/^screenwriters?$/i, /^writers?$/i], 2, true);
  if (writers.length > 0) {
    crew.push({
      role: writers.length === 1 ? "Writer" : "Writers",
      names: writers,
    });
  }

  return crew.slice(0, 4);
}

export function normalizeFilm(raw: RawFilm): NormalizedFilm {
  const rawSections = cleanStringList(raw.sections);
  const formats = cleanStringList(raw.formats);
  const category = classifyCategory(rawSections, formats);
  const sections = rawSections.length > 0 ? rawSections : ["New Frontier"];

  const rawDesc = raw.description || raw.shortDescription || "";
  const availableOnline = /available online for public/i.test(rawDesc);
  const fullDescription = stripBoilerplate(rawDesc);
  const shortSource = stripBoilerplate(raw.shortDescription) || fullDescription;
  const shortDescription =
    shortSource.length > 260
      ? `${shortSource.slice(0, 257).replace(/\s+\S*$/, "")}…`
      : shortSource;

  const { creatorRole, creatorNames } = resolveCreators(raw);
  const primaryStill = cleanText(raw.stillImage);
  const stillImages = cleanStringList([
    primaryStill,
    ...(raw.stillImages ?? []),
  ]);

  return {
    id: cleanText(raw.id),
    name: cleanText(raw.name),
    url: cleanText(raw.url),
    sections,
    category,
    formats,
    genres: cleanStringList(raw.genres),
    interests: cleanStringList(raw.interests),
    accessibility: cleanStringList(raw.accessibility),
    runtime: Number.isFinite(raw.runtime) ? Math.max(0, Math.round(raw.runtime)) : 0,
    country: cleanText(raw.country),
    language: cleanText(raw.language),
    year: cleanText(raw.year),
    availableOnline,
    hasMatinee: raw.hasMatinee,
    screenings: raw.screenings,
    screeningSlots: raw.screeningSlots,
    creatorRole,
    creatorNames,
    cast: splitNames(raw.cast),
    additionalCast: splitNames(raw.additionalCast),
    keyCrew: extractKeyCrew(raw.credits, creatorNames),
    shortDescription,
    fullDescription: fullDescription || shortDescription,
    stillImage: primaryStill,
    stillImages,
    rawTrailerUrl: cleanText(raw.trailerUrl),
  };
}

export function normalizeProgram(rawFilms: RawFilm[]): NormalizedFilm[] {
  return rawFilms
    .filter((film) => !isPlaceholderFilm(film))
    .map((film) => normalizeFilm(film));
}
