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
  source: "sundance" | "tmdb" | "youtube" | "vimeo";
}

export interface DirectorVibeTrailer {
  workTitle: string;
  workYear?: string;
  directorName: string;
  trailer: TrailerInfo;
}

export interface MeetTheArtistVideo {
  url: string;
  embedUrl: string;
  title: string;
  duration?: string;
}

export interface CastMember {
  name: string;
  imageUrl?: string;
  knownFor?: string;
}

export interface KeyCrewCredit {
  role: string;
  names: string[];
  highlight?: boolean;
}

export interface ScreeningSlot {
  date: string;
  dayLabel: string;
  timeLabel: string;
  hour: number;
  venue?: string;
  isMatineePass: boolean;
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
  screeningSlots?: ScreeningSlot[];
  creatorRole: CreatorRole;
  directors: DirectorProfile[];
  cast: string[];
  castMembers: CastMember[];
  additionalCast: string[];
  keyCrew: KeyCrewCredit[];
  shortDescription: string;
  fullDescription: string;
  stillImage: string;
  stillImages: string[];
  trailer: TrailerInfo | null;
  directorVibeTrailer: DirectorVibeTrailer | null;
  meetTheArtist: MeetTheArtistVideo | null;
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
    withDirectorVibe?: number;
    withMeetTheArtist?: number;
    withCastPortraits?: number;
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

export type TimeBoundaryMode = "finish_by" | "start_before";

export interface DayTimeWindow {
  startMin: number;
  endMin: number;
}

export interface PlannerConfig {
  selectedDays: string[];
  defaultWindow: DayTimeWindow;
  dayOverrides: Record<string, DayTimeWindow>;
  timeMode: TimeBoundaryMode;
  bufferMinutes: number;
  matineePassOnly: boolean;
  maxTotalTickets: number | null;
  maxPerDay: number | null;
  includeInterested: boolean;
  includeRoulette: boolean;
  pinnedSlots: Record<string, string>;
  excludedFilmIds: string[];
}

export interface SessionSnapshot {
  version: 1;
  exportedAt: string;
  currentFilmId: string | null;
  reviews: Record<string, FilmReview>;
  planner?: PlannerConfig;
}
