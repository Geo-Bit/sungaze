import type {
  CreatorRole,
  DirectorWork,
  FilmCategory,
  KeyCrewCredit,
  MeetTheArtistVideo,
  ScreeningSlot,
  TrailerInfo,
} from "../../src/types/film.ts";

export interface RawFilm {
  id: string;
  name: string;
  url: string;
  sections: string[];
  formats: string[];
  genres: string[];
  interests: string[];
  accessibility: string[];
  runtime: number;
  country: string;
  language: string;
  year: string;
  director: string;
  cast: string;
  additionalCast: string;
  credits: Record<string, string>;
  shortDescription: string;
  description: string;
  stillImage: string;
  stillImages?: string[];
  trailerUrl: string;
  hasMatinee?: boolean;
  screenings?: string[];
  screeningSlots?: ScreeningSlot[];
}

export interface RawProgramFile {
  count: number;
  films: RawFilm[];
}

export interface NormalizedFilm {
  id: string;
  name: string;
  url: string;
  sections: string[];
  category: FilmCategory;
  formats: string[];
  genres: string[];
  interests: string[];
  accessibility: string[];
  runtime: number;
  country: string;
  language: string;
  year: string;
  availableOnline: boolean;
  hasMatinee?: boolean;
  screenings?: string[];
  screeningSlots?: ScreeningSlot[];
  creatorRole: CreatorRole;
  creatorNames: string[];
  cast: string[];
  additionalCast: string[];
  keyCrew: KeyCrewCredit[];
  shortDescription: string;
  fullDescription: string;
  stillImage: string;
  stillImages: string[];
  rawTrailerUrl: string;
}

export interface PersonCacheEntry {
  previousWorks: DirectorWork[];
  popularity: number;
  source: "tmdb" | "wikidata" | "none";
  checkedAt: string;
}

export interface CastCacheEntry {
  popularity: number;
  imageUrl?: string;
  knownFor?: string;
  source?: "tmdb" | "wikipedia" | "none";
  checkedAt: string;
}

export interface WorkTrailerCacheEntry {
  trailer: TrailerInfo | null;
  checkedAt: string;
}

export interface FilmCacheEntry {
  trailer: TrailerInfo | null;
  meetTheArtist?: MeetTheArtistVideo | null;
  extraStills?: string[];
  tmdbPopularity: number;
  trailerCheckedAt: string;
  meetTheArtistCheckedAt?: string;
  tmdbCheckedAt?: string;
}

export interface EnrichmentCache {
  version: 1;
  people: Record<string, PersonCacheEntry>;
  cast: Record<string, CastCacheEntry>;
  films: Record<string, FilmCacheEntry>;
  workTrailers?: Record<string, WorkTrailerCacheEntry>;
}
