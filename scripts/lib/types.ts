import type {
  CreatorRole,
  DirectorWork,
  FilmCategory,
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
  trailerUrl: string;
  hasMatinee?: boolean;
  screenings?: string[];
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
  creatorRole: CreatorRole;
  creatorNames: string[];
  cast: string[];
  additionalCast: string[];
  shortDescription: string;
  fullDescription: string;
  stillImage: string;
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
  checkedAt: string;
}

export interface FilmCacheEntry {
  trailer: TrailerInfo | null;
  tmdbPopularity: number;
  trailerCheckedAt: string;
  tmdbCheckedAt?: string;
}

export interface EnrichmentCache {
  version: 1;
  people: Record<string, PersonCacheEntry>;
  cast: Record<string, CastCacheEntry>;
  films: Record<string, FilmCacheEntry>;
}
