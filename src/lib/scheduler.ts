import type {
  DayTimeWindow,
  EnrichedFilm,
  FilmReview,
  PlannerConfig,
  ReviewStatus,
  ScreeningSlot,
  TimeBoundaryMode,
} from "../types/film.ts";

export type ShortlistStatus = Exclude<ReviewStatus, "pass">;

export interface EvaluatedSlot {
  slotId: string;
  slot: ScreeningSlot;
  startMin: number;
  endMin: number;
  eligible: boolean;
  ineligibleReason?: "day" | "matinee" | "window";
}

export interface ScheduledItem {
  film: EnrichedFilm;
  status: ShortlistStatus;
  slotId: string;
  slot: ScreeningSlot;
  startMin: number;
  endMin: number;
  isPinned: boolean;
  pinnedConflict: boolean;
  eligibleSlotCount: number;
}

export type UnscheduledReason =
  | "excluded"
  | "no_screenings"
  | "outside_constraints"
  | "ticket_limit"
  | "conflict";

export interface UnscheduledItem {
  film: EnrichedFilm;
  status: ShortlistStatus;
  reason: UnscheduledReason;
  conflictWith: string[];
  eligibleSlots: EvaluatedSlot[];
  allSlots: EvaluatedSlot[];
}

export interface ScheduleStats {
  totalShortlisted: number;
  mustSeeTotal: number;
  mustSeeScheduled: number;
  rouletteTotal: number;
  rouletteScheduled: number;
  interestedTotal: number;
  interestedScheduled: number;
  totalScheduled: number;
  hasPinConflicts: boolean;
}

export interface ScheduleResult {
  scheduled: ScheduledItem[];
  unscheduled: UnscheduledItem[];
  alternateSlotsByFilm: Record<string, EvaluatedSlot[]>;
  stats: ScheduleStats;
}

export const MATINEE_PASS_DAYS = [
  "2027-01-25",
  "2027-01-26",
  "2027-01-27",
  "2027-01-28",
  "2027-01-29",
];

const DEFAULT_RUNTIME_MIN = 95;
const MAX_SEARCH_NODES = 25_000;

export function parseTimeLabelToMinutes(
  timeLabel: string,
  fallbackHour = 12,
): number {
  const m = timeLabel.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return Math.max(0, Math.min(23, fallbackHour)) * 60;
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const meridiem = m[3].toUpperCase();
  if (meridiem === "PM" && hour < 12) hour += 12;
  if (meridiem === "AM" && hour === 12) hour = 0;
  return hour * 60 + minute;
}

export function formatMinutesToTime(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hour24 = Math.floor(wrapped / 60);
  const minute = wrapped % 60;
  const meridiem = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${meridiem}`;
}

export function makeSlotId(filmId: string, slot: ScreeningSlot): string {
  const startMin = parseTimeLabelToMinutes(slot.timeLabel, slot.hour);
  return `${filmId}|${slot.date}|${startMin}`;
}

export function getDayWindow(
  config: PlannerConfig,
  date: string,
): DayTimeWindow {
  return config.dayOverrides[date] ?? config.defaultWindow;
}

export function createDefaultPlannerConfig(
  availableDays: string[],
  preset: "default" | "matinee_pass" | "workday_matinee" = "default",
): PlannerConfig {
  const sortedDays = [...availableDays].sort();
  if (preset === "matinee_pass") {
    const matDays = sortedDays.filter((d) => MATINEE_PASS_DAYS.includes(d));
    return {
      selectedDays: matDays.length > 0 ? matDays : sortedDays,
      defaultWindow: { startMin: 8 * 60, endMin: 17 * 60 },
      dayOverrides: {},
      timeMode: "start_before",
      bufferMinutes: 30,
      matineePassOnly: true,
      maxTotalTickets: 10,
      maxPerDay: null,
      includeInterested: true,
      includeRoulette: true,
      pinnedSlots: {},
      excludedFilmIds: [],
    };
  }
  if (preset === "workday_matinee") {
    const matDays = sortedDays.filter((d) => MATINEE_PASS_DAYS.includes(d));
    return {
      selectedDays: matDays.length > 0 ? matDays : sortedDays,
      defaultWindow: { startMin: 11 * 60, endMin: 16 * 60 },
      dayOverrides: {},
      timeMode: "finish_by",
      bufferMinutes: 30,
      matineePassOnly: true,
      maxTotalTickets: 10,
      maxPerDay: null,
      includeInterested: true,
      includeRoulette: true,
      pinnedSlots: {},
      excludedFilmIds: [],
    };
  }

  return {
    selectedDays: sortedDays,
    defaultWindow: { startMin: 8 * 60, endMin: 23 * 60 },
    dayOverrides: {},
    timeMode: "finish_by",
    bufferMinutes: 30,
    matineePassOnly: false,
    maxTotalTickets: null,
    maxPerDay: null,
    includeInterested: true,
    includeRoulette: true,
    pinnedSlots: {},
    excludedFilmIds: [],
  };
}

function isValidWindow(val: unknown): val is DayTimeWindow {
  if (!val || typeof val !== "object" || Array.isArray(val)) return false;
  const rec = val as Record<string, unknown>;
  return (
    typeof rec.startMin === "number" &&
    typeof rec.endMin === "number" &&
    Number.isFinite(rec.startMin) &&
    Number.isFinite(rec.endMin) &&
    rec.startMin >= 0 &&
    rec.startMin <= 1440 &&
    rec.endMin >= 0 &&
    rec.endMin <= 1440
  );
}

export function normalizePlannerConfig(
  raw: unknown,
  availableDays: string[],
  validFilmIds?: Set<string>,
): PlannerConfig {
  const fallback = createDefaultPlannerConfig(availableDays);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return fallback;
  }

  const rec = raw as Record<string, unknown>;
  const daySet = new Set(availableDays);
  const selectedDays = Array.isArray(rec.selectedDays)
    ? rec.selectedDays.filter(
        (d): d is string =>
          typeof d === "string" && (daySet.size === 0 || daySet.has(d)),
      )
    : fallback.selectedDays;

  const defaultWindow = isValidWindow(rec.defaultWindow)
    ? rec.defaultWindow
    : fallback.defaultWindow;

  const dayOverrides: Record<string, DayTimeWindow> = {};
  if (
    rec.dayOverrides &&
    typeof rec.dayOverrides === "object" &&
    !Array.isArray(rec.dayOverrides)
  ) {
    for (const [day, win] of Object.entries(
      rec.dayOverrides as Record<string, unknown>,
    )) {
      if ((daySet.size === 0 || daySet.has(day)) && isValidWindow(win)) {
        dayOverrides[day] = { startMin: win.startMin, endMin: win.endMin };
      }
    }
  }

  const timeMode: TimeBoundaryMode =
    rec.timeMode === "start_before" ? "start_before" : "finish_by";

  const bufferMinutes =
    typeof rec.bufferMinutes === "number" &&
    Number.isFinite(rec.bufferMinutes) &&
    rec.bufferMinutes >= 0 &&
    rec.bufferMinutes <= 180
      ? Math.round(rec.bufferMinutes)
      : fallback.bufferMinutes;

  const maxTotalTickets =
    typeof rec.maxTotalTickets === "number" &&
    Number.isInteger(rec.maxTotalTickets) &&
    rec.maxTotalTickets >= 1
      ? rec.maxTotalTickets
      : null;

  const maxPerDay =
    typeof rec.maxPerDay === "number" &&
    Number.isInteger(rec.maxPerDay) &&
    rec.maxPerDay >= 1
      ? rec.maxPerDay
      : null;

  const pinnedSlots: Record<string, string> = {};
  if (
    rec.pinnedSlots &&
    typeof rec.pinnedSlots === "object" &&
    !Array.isArray(rec.pinnedSlots)
  ) {
    for (const [fid, sid] of Object.entries(
      rec.pinnedSlots as Record<string, unknown>,
    )) {
      if (
        typeof sid === "string" &&
        sid.length > 0 &&
        (!validFilmIds || validFilmIds.has(fid))
      ) {
        pinnedSlots[fid] = sid;
      }
    }
  }

  const excludedFilmIds = Array.isArray(rec.excludedFilmIds)
    ? Array.from(
        new Set(
          rec.excludedFilmIds.filter(
            (id): id is string =>
              typeof id === "string" && (!validFilmIds || validFilmIds.has(id)),
          ),
        ),
      )
    : [];

  return {
    selectedDays,
    defaultWindow,
    dayOverrides,
    timeMode,
    bufferMinutes,
    matineePassOnly: Boolean(rec.matineePassOnly),
    maxTotalTickets,
    maxPerDay,
    includeInterested:
      typeof rec.includeInterested === "boolean" ? rec.includeInterested : true,
    includeRoulette:
      typeof rec.includeRoulette === "boolean" ? rec.includeRoulette : true,
    pinnedSlots,
    excludedFilmIds,
  };
}

export function slotsConflict(
  a: { date: string; startMin: number; endMin: number },
  b: { date: string; startMin: number; endMin: number },
  bufferMinutes: number,
): boolean {
  if (a.date !== b.date) return false;
  return (
    a.startMin < b.endMin + bufferMinutes &&
    b.startMin < a.endMin + bufferMinutes
  );
}

export function evaluateFilmSlots(
  film: EnrichedFilm,
  config: PlannerConfig,
): EvaluatedSlot[] {
  const selectedSet = new Set(config.selectedDays);
  const duration = film.runtime > 0 ? film.runtime : DEFAULT_RUNTIME_MIN;

  return (film.screeningSlots ?? []).map((slot) => {
    const startMin = parseTimeLabelToMinutes(slot.timeLabel, slot.hour);
    const endMin = startMin + duration;
    const slotId = `${film.id}|${slot.date}|${startMin}`;

    if (!selectedSet.has(slot.date)) {
      return {
        slotId,
        slot,
        startMin,
        endMin,
        eligible: false,
        ineligibleReason: "day",
      };
    }

    if (config.matineePassOnly && !slot.isMatineePass) {
      return {
        slotId,
        slot,
        startMin,
        endMin,
        eligible: false,
        ineligibleReason: "matinee",
      };
    }

    const win = getDayWindow(config, slot.date);
    const validWindow = win.endMin > win.startMin;
    const fitsWindow =
      validWindow &&
      startMin >= win.startMin &&
      (config.timeMode === "start_before"
        ? startMin < win.endMin
        : endMin <= win.endMin);

    if (!fitsWindow) {
      return {
        slotId,
        slot,
        startMin,
        endMin,
        eligible: false,
        ineligibleReason: "window",
      };
    }

    return {
      slotId,
      slot,
      startMin,
      endMin,
      eligible: true,
    };
  });
}

function getFilmWeight(status: ShortlistStatus, priorityRank: number): number {
  const rankBonus = Math.max(0, 500 - priorityRank);
  if (status === "must_see") return 100_000 + rankBonus;
  if (status === "roulette") return 50_000 + rankBonus;
  return 1_000 + rankBonus;
}

interface SolverCandidate {
  film: EnrichedFilm;
  status: ShortlistStatus;
  weight: number;
  slots: EvaluatedSlot[];
}

export function optimizeSchedule(
  films: EnrichedFilm[],
  reviews: Record<string, FilmReview>,
  config: PlannerConfig,
): ScheduleResult {
  const excludedSet = new Set(config.excludedFilmIds);
  const shortlisted: Array<{ film: EnrichedFilm; status: ShortlistStatus }> = [];

  for (const film of films) {
    const status = reviews[film.id]?.status;
    if (!status || status === "pass") continue;
    if (status === "interested" && !config.includeInterested) continue;
    if (status === "roulette" && !config.includeRoulette) continue;
    shortlisted.push({ film, status });
  }

  const alternateSlotsByFilm: Record<string, EvaluatedSlot[]> = {};
  const evaluatedByFilm = new Map<string, EvaluatedSlot[]>();
  for (const { film } of shortlisted) {
    const slots = evaluateFilmSlots(film, config);
    evaluatedByFilm.set(film.id, slots);
    alternateSlotsByFilm[film.id] = slots;
  }

  const pinnedItems: ScheduledItem[] = [];
  const pinnedFilmIds = new Set<string>();
  const dayCounts = new Map<string, number>();

  // Step 1: Place explicitly pinned slots first (if still within current constraints)
  for (const { film, status } of shortlisted) {
    if (excludedSet.has(film.id)) continue;
    const pinnedSlotId = config.pinnedSlots[film.id];
    if (!pinnedSlotId) continue;

    const allSlots = evaluatedByFilm.get(film.id) ?? [];
    const hit = allSlots.find((s) => s.slotId === pinnedSlotId && s.eligible);
    if (!hit) continue;

    pinnedFilmIds.add(film.id);
    dayCounts.set(hit.slot.date, (dayCounts.get(hit.slot.date) ?? 0) + 1);
    pinnedItems.push({
      film,
      status,
      slotId: hit.slotId,
      slot: hit.slot,
      startMin: hit.startMin,
      endMin: hit.endMin,
      isPinned: true,
      pinnedConflict: false,
      eligibleSlotCount: allSlots.filter((s) => s.eligible).length,
    });
  }

  // Flag any user-created overlap between two pinned films
  for (let i = 0; i < pinnedItems.length; i++) {
    for (let j = i + 1; j < pinnedItems.length; j++) {
      if (
        slotsConflict(
          {
            date: pinnedItems[i].slot.date,
            startMin: pinnedItems[i].startMin,
            endMin: pinnedItems[i].endMin,
          },
          {
            date: pinnedItems[j].slot.date,
            startMin: pinnedItems[j].startMin,
            endMin: pinnedItems[j].endMin,
          },
          config.bufferMinutes,
        )
      ) {
        pinnedItems[i].pinnedConflict = true;
        pinnedItems[j].pinnedConflict = true;
      }
    }
  }

  // Step 2: Build solver candidates for unpinned, non-excluded films with >=1 slot not conflicting with pins
  const solverCandidates: SolverCandidate[] = [];
  for (const { film, status } of shortlisted) {
    if (excludedSet.has(film.id) || pinnedFilmIds.has(film.id)) continue;
    const eligible = (evaluatedByFilm.get(film.id) ?? []).filter((s) => {
      if (!s.eligible) return false;
      return !pinnedItems.some((p) =>
        slotsConflict(
          { date: p.slot.date, startMin: p.startMin, endMin: p.endMin },
          { date: s.slot.date, startMin: s.startMin, endMin: s.endMin },
          config.bufferMinutes,
        ),
      );
    });
    if (eligible.length === 0) continue;

    solverCandidates.push({
      film,
      status,
      weight: getFilmWeight(status, film.priorityRank),
      slots: eligible,
    });
  }

  // Order candidates by tier weight descending, then fewest eligible slots first (MCV)
  solverCandidates.sort((a, b) => {
    const tierA = Math.floor(a.weight / 10_000);
    const tierB = Math.floor(b.weight / 10_000);
    if (tierB !== tierA) return tierB - tierA;
    if (a.slots.length !== b.slots.length) return a.slots.length - b.slots.length;
    return b.weight - a.weight;
  });

  // Sort each candidate's slots by least-constraining conflicts against other candidates, then chronologically
  for (let i = 0; i < solverCandidates.length; i++) {
    const cand = solverCandidates[i];
    const conflictCount = new Map<string, number>();
    for (const slot of cand.slots) {
      let c = 0;
      for (let j = 0; j < solverCandidates.length; j++) {
        if (i === j) continue;
        if (
          solverCandidates[j].slots.some((other) =>
            slotsConflict(
              { date: slot.slot.date, startMin: slot.startMin, endMin: slot.endMin },
              {
                date: other.slot.date,
                startMin: other.startMin,
                endMin: other.endMin,
              },
              config.bufferMinutes,
            ),
          )
        ) {
          c++;
        }
      }
      conflictCount.set(slot.slotId, c);
    }
    cand.slots.sort((a, b) => {
      const ca = conflictCount.get(a.slotId) ?? 0;
      const cb = conflictCount.get(b.slotId) ?? 0;
      if (ca !== cb) return ca - cb;
      if (a.slot.date !== b.slot.date) return a.slot.date.localeCompare(b.slot.date);
      return a.startMin - b.startMin;
    });
  }

  const remainingTotalSlots =
    config.maxTotalTickets !== null
      ? Math.max(0, config.maxTotalTickets - pinnedItems.length)
      : solverCandidates.length;

  // Precompute suffix upper bounds for fast pruning
  const n = solverCandidates.length;
  const suffixWeights: number[] = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    suffixWeights[i] = suffixWeights[i + 1] + solverCandidates[i].weight;
  }

  const chosen: Array<{ candIdx: number; slot: EvaluatedSlot }> = [];
  let bestChoice: Array<{ candIdx: number; slot: EvaluatedSlot }> = [];
  let bestScore = -1;
  let nodesVisited = 0;
  let hitBudget = false;

  const currentDayCounts = new Map(dayCounts);

  const upperBound = (idx: number, capLeft: number): number => {
    if (capLeft <= 0 || idx >= n) return 0;
    if (capLeft >= n - idx) return suffixWeights[idx];
    // Candidates are grouped by descending tier weight; sum top `capLeft` remaining weights
    const remaining = solverCandidates
      .slice(idx)
      .map((c) => c.weight)
      .sort((a, b) => b - a);
    let sum = 0;
    for (let k = 0; k < capLeft && k < remaining.length; k++) {
      sum += remaining[k];
    }
    return sum;
  };

  const dfs = (idx: number, score: number, capLeft: number): void => {
    nodesVisited++;
    if (nodesVisited > MAX_SEARCH_NODES) {
      hitBudget = true;
      return;
    }

    if (score > bestScore) {
      bestScore = score;
      bestChoice = chosen.slice();
    }

    if (idx >= n || capLeft <= 0) return;
    if (score + upperBound(idx, capLeft) <= bestScore) return;

    const cand = solverCandidates[idx];

    for (const slot of cand.slots) {
      const date = slot.slot.date;
      const dayCount = currentDayCounts.get(date) ?? 0;
      if (config.maxPerDay !== null && dayCount >= config.maxPerDay) {
        continue;
      }

      let overlaps = false;
      for (let k = 0; k < chosen.length; k++) {
        const prev = chosen[k].slot;
        if (
          slotsConflict(
            { date: prev.slot.date, startMin: prev.startMin, endMin: prev.endMin },
            { date, startMin: slot.startMin, endMin: slot.endMin },
            config.bufferMinutes,
          )
        ) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      chosen.push({ candIdx: idx, slot });
      currentDayCounts.set(date, dayCount + 1);
      dfs(idx + 1, score + cand.weight, capLeft - 1);
      currentDayCounts.set(date, dayCount);
      chosen.pop();

      if (hitBudget) return;
    }

    // Also branch on skipping this film (needed when skipping allows a higher-weight combo)
    if (!hitBudget) {
      dfs(idx + 1, score, capLeft);
    }
  };

  if (remainingTotalSlots > 0 && n > 0) {
    dfs(0, 0, remainingTotalSlots);
  }

  // If huge shortlist hit search budget, greedily fill any open gaps with remaining candidates
  const chosenIndices = new Set(bestChoice.map((b) => b.candIdx));
  if (hitBudget && bestChoice.length < remainingTotalSlots) {
    const greedyDayCounts = new Map(dayCounts);
    for (const item of bestChoice) {
      const d = item.slot.slot.date;
      greedyDayCounts.set(d, (greedyDayCounts.get(d) ?? 0) + 1);
    }
    const orderedByWeight = solverCandidates
      .map((cand, candIdx) => ({ cand, candIdx }))
      .sort((a, b) => b.cand.weight - a.cand.weight);

    for (const { cand, candIdx } of orderedByWeight) {
      if (bestChoice.length >= remainingTotalSlots) break;
      if (chosenIndices.has(candIdx)) continue;
      for (const slot of cand.slots) {
        const d = slot.slot.date;
        if (
          config.maxPerDay !== null &&
          (greedyDayCounts.get(d) ?? 0) >= config.maxPerDay
        ) {
          continue;
        }
        const overlaps = bestChoice.some((prev) =>
          slotsConflict(
            {
              date: prev.slot.slot.date,
              startMin: prev.slot.startMin,
              endMin: prev.slot.endMin,
            },
            { date: d, startMin: slot.startMin, endMin: slot.endMin },
            config.bufferMinutes,
          ),
        );
        if (!overlaps) {
          bestChoice.push({ candIdx, slot });
          chosenIndices.add(candIdx);
          greedyDayCounts.set(d, (greedyDayCounts.get(d) ?? 0) + 1);
          break;
        }
      }
    }
  }

  const autoScheduled: ScheduledItem[] = bestChoice.map(({ candIdx, slot }) => {
    const cand = solverCandidates[candIdx];
    const allSlots = evaluatedByFilm.get(cand.film.id) ?? [];
    return {
      film: cand.film,
      status: cand.status,
      slotId: slot.slotId,
      slot: slot.slot,
      startMin: slot.startMin,
      endMin: slot.endMin,
      isPinned: false,
      pinnedConflict: false,
      eligibleSlotCount: allSlots.filter((s) => s.eligible).length,
    };
  });

  const scheduled = [...pinnedItems, ...autoScheduled].sort((a, b) => {
    if (a.slot.date !== b.slot.date) return a.slot.date.localeCompare(b.slot.date);
    if (a.startMin !== b.startMin) return a.startMin - b.startMin;
    return a.film.priorityRank - b.film.priorityRank;
  });

  const scheduledFilmIds = new Set(scheduled.map((s) => s.film.id));
  const finalDayCounts = new Map<string, number>();
  for (const s of scheduled) {
    finalDayCounts.set(s.slot.date, (finalDayCounts.get(s.slot.date) ?? 0) + 1);
  }

  // Step 3: Compute explainable diagnostics for every unscheduled shortlisted film
  const unscheduled: UnscheduledItem[] = [];
  for (const { film, status } of shortlisted) {
    if (scheduledFilmIds.has(film.id)) continue;
    const allSlots = evaluatedByFilm.get(film.id) ?? [];
    const eligibleSlots = allSlots.filter((s) => s.eligible);

    if (excludedSet.has(film.id)) {
      unscheduled.push({
        film,
        status,
        reason: "excluded",
        conflictWith: [],
        eligibleSlots,
        allSlots,
      });
      continue;
    }

    if (allSlots.length === 0) {
      unscheduled.push({
        film,
        status,
        reason: "no_screenings",
        conflictWith: [],
        eligibleSlots: [],
        allSlots: [],
      });
      continue;
    }

    if (eligibleSlots.length === 0) {
      unscheduled.push({
        film,
        status,
        reason: "outside_constraints",
        conflictWith: [],
        eligibleSlots: [],
        allSlots,
      });
      continue;
    }

    // Check if any eligible slot is conflict-free (if so, ticket/day limit stopped it)
    const conflictNames = new Set<string>();
    let hasConflictFreeSlot = false;
    for (const slot of eligibleSlots) {
      const blockers = scheduled.filter((item) =>
        slotsConflict(
          { date: item.slot.date, startMin: item.startMin, endMin: item.endMin },
          { date: slot.slot.date, startMin: slot.startMin, endMin: slot.endMin },
          config.bufferMinutes,
        ),
      );
      if (blockers.length === 0) {
        hasConflictFreeSlot = true;
      } else {
        for (const b of blockers) conflictNames.add(b.film.name);
      }
    }

    const hitTotalLimit =
      config.maxTotalTickets !== null &&
      scheduled.length >= config.maxTotalTickets;
    const hitDayLimit =
      config.maxPerDay !== null &&
      eligibleSlots.every(
        (s) => (finalDayCounts.get(s.slot.date) ?? 0) >= config.maxPerDay!,
      );

    const reason: UnscheduledReason =
      hasConflictFreeSlot && (hitTotalLimit || hitDayLimit)
        ? "ticket_limit"
        : "conflict";

    unscheduled.push({
      film,
      status,
      reason,
      conflictWith: Array.from(conflictNames).slice(0, 3),
      eligibleSlots,
      allSlots,
    });
  }

  // Sort unscheduled: Must See first, then Roulette, then Interested; actionable conflicts before excluded
  const reasonOrder: Record<UnscheduledReason, number> = {
    conflict: 0,
    ticket_limit: 1,
    outside_constraints: 2,
    no_screenings: 3,
    excluded: 4,
  };
  const statusOrder: Record<ShortlistStatus, number> = {
    must_see: 0,
    roulette: 1,
    interested: 2,
  };
  unscheduled.sort((a, b) => {
    if (reasonOrder[a.reason] !== reasonOrder[b.reason]) {
      return reasonOrder[a.reason] - reasonOrder[b.reason];
    }
    if (statusOrder[a.status] !== statusOrder[b.status]) {
      return statusOrder[a.status] - statusOrder[b.status];
    }
    return a.film.priorityRank - b.film.priorityRank;
  });

  const stats: ScheduleStats = {
    totalShortlisted: shortlisted.length,
    mustSeeTotal: shortlisted.filter((x) => x.status === "must_see").length,
    mustSeeScheduled: scheduled.filter((x) => x.status === "must_see").length,
    rouletteTotal: shortlisted.filter((x) => x.status === "roulette").length,
    rouletteScheduled: scheduled.filter((x) => x.status === "roulette").length,
    interestedTotal: shortlisted.filter((x) => x.status === "interested").length,
    interestedScheduled: scheduled.filter((x) => x.status === "interested")
      .length,
    totalScheduled: scheduled.length,
    hasPinConflicts: scheduled.some((s) => s.pinnedConflict),
  };

  return {
    scheduled,
    unscheduled,
    alternateSlotsByFilm,
    stats,
  };
}
