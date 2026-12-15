export type FilmCategory = "feature" | "episodic" | "shorts" | "new_frontier";

export type CreatorRole = "Director" | "Creator" | "Lead Artist";

export interface DirectorWork {
  title: string;
  year?: string;
}

export interface DirectorProfile {
  name: string;
  previousWorks: DirectorWork[];
  popularity?: number;
}

export interface TrailerInfo {
  url: string;
  embedUrl: string;
  provider: "youtube" | "vimeo" | "direct";
  title?: string;
  source: "sundance" | "tmdb" | "youtube";
}

export interface PriorityBreakdown {
  section: number;
  pedigree: number;
  buzz: number;
  readiness: number;
}

export interface EnrichedFilm {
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
  directors: DirectorProfile[];
  cast: string[];
  additionalCast: string[];
  shortDescription: string;
  fullDescription: string;
  stillImage: string;
  trailer: TrailerInfo | null;
  priorityScore: number;
  priorityRank: number;
  priorityBreakdown: PriorityBreakdown;
}

export interface EnrichedProgram {
  generatedAt: string;
  festival: "Sundance 2027";
  sourceStats: {
    rawCount: number;
    filteredCount: number;
    withTrailer: number;
    withDirectorHistory: number;
    tmdbEnabled: boolean;
  };
  films: EnrichedFilm[];
}

export type ReviewStatus = "must_see" | "interested" | "pass" | "roulette";

export interface FilmReview {
  status: ReviewStatus;
  note?: string;
  updatedAt: string;
}

export interface SessionSnapshot {
  version: 1;
  exportedAt: string;
  currentFilmId: string | null;
  reviews: Record<string, FilmReview>;
}
