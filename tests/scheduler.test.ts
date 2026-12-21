import { describe, expect, it } from "vitest";
import type { EnrichedFilm, FilmReview, PlannerConfig } from "../src/types/film.ts";
import {
  createDefaultPlannerConfig,
  formatMinutesToTime,
  makeSlotId,
  optimizeSchedule,
  parseTimeLabelToMinutes,
} from "../src/lib/scheduler.ts";

function makeFilm(
  id: string,
  name: string,
  runtime: number,
  priorityRank: number,
  screeningSlots: EnrichedFilm["screeningSlots"],
): EnrichedFilm {
  return {
    id,
    name,
    url: `https://festival.sundance.org/program/film/${id}`,
    sections: ["Premieres"],
    category: "feature",
    formats: ["Film", "Feature"],
    genres: ["Drama"],
    interests: [],
    accessibility: [],
    runtime,
    country: "United States",
    language: "English",
    year: "2027",
    availableOnline: false,
    hasMatinee: Boolean(screeningSlots?.some((s) => s.isMatineePass)),
    screeningSlots,
    creatorRole: "Director",
    directors: [{ name: "Dir", previousWorks: [] }],
    cast: [],
    castMembers: [],
    additionalCast: [],
    keyCrew: [],
    shortDescription: "Synopsis",
    fullDescription: "Synopsis",
    stillImage: "",
    stillImages: [],
    trailer: null,
    directorVibeTrailer: null,
    meetTheArtist: null,
    priorityScore: 80 - priorityRank,
    priorityRank,
    priorityBreakdown: { section: 45, pedigree: 15, buzz: 10, readiness: 10 },
  };
}

describe("scheduler time parsing & formatting", () => {
  it("parses 12-hour time labels into exact minutes from midnight and formats cleanly", () => {
    expect(parseTimeLabelToMinutes("8:30 AM")).toBe(510);
    expect(parseTimeLabelToMinutes("12:00 PM")).toBe(720);
    expect(parseTimeLabelToMinutes("12:15 PM")).toBe(735);
    expect(parseTimeLabelToMinutes("3:45 PM")).toBe(945);
    expect(parseTimeLabelToMinutes("12:00 AM")).toBe(0);

    expect(formatMinutesToTime(510)).toBe("8:30 AM");
    expect(formatMinutesToTime(720)).toBe("12:00 PM");
    expect(formatMinutesToTime(960)).toBe("4:00 PM");
    expect(formatMinutesToTime(1440)).toBe("12:00 AM");
  });
});

describe("Branch-and-Bound festival schedule optimizer", () => {
  const days = ["2027-01-25", "2027-01-26", "2027-01-27"];

  it("finds globally optimal non-overlapping schedule prioritizing Must See > Roulette > Interested", () => {
    // Film A (Must See): plays Mon 12:00 PM OR Tue 12:00 PM
    // Film B (Must See): ONLY plays Mon 12:30 PM (overlaps A's Mon showing!)
    // Film C (Interested): plays Mon 12:00 PM OR Wed 12:00 PM
    // Film D (Blind Roulette): plays Tue 3:00 PM
    // Global optimum MUST move A to Tue 12:00 PM so B fits on Mon 12:30 PM, plus D on Tue 3:00 PM (with 30m buffer after 100m film -> ends 1:40 PM + 30m = 2:10 PM <= 3:00 PM) and C on Wed!
    const filmA = makeFilm("a", "Must See A", 100, 1, [
      { date: "2027-01-25", dayLabel: "Mon, Jan 25", timeLabel: "12:00 PM", hour: 12, venue: "Boulder Theater", isMatineePass: true },
      { date: "2027-01-26", dayLabel: "Tue, Jan 26", timeLabel: "12:00 PM", hour: 12, venue: "Casey", isMatineePass: true },
    ]);
    const filmB = makeFilm("b", "Must See B", 95, 2, [
      { date: "2027-01-25", dayLabel: "Mon, Jan 25", timeLabel: "12:30 PM", hour: 12, venue: "BHS Theater", isMatineePass: true },
    ]);
    const filmC = makeFilm("c", "Interested C", 90, 3, [
      { date: "2027-01-25", dayLabel: "Mon, Jan 25", timeLabel: "12:00 PM", hour: 12, venue: "eTown Hall", isMatineePass: true },
      { date: "2027-01-27", dayLabel: "Wed, Jan 27", timeLabel: "12:00 PM", hour: 12, venue: "eTown Hall", isMatineePass: true },
    ]);
    const filmD = makeFilm("d", "Blind Roulette D", 90, 4, [
      { date: "2027-01-26", dayLabel: "Tue, Jan 26", timeLabel: "3:00 PM", hour: 15, venue: "Macky Auditorium", isMatineePass: true },
    ]);

    const reviews: Record<string, FilmReview> = {
      a: { status: "must_see", updatedAt: "2026-12-21T08:00:00Z" },
      b: { status: "must_see", updatedAt: "2026-12-21T08:00:00Z" },
      c: { status: "interested", updatedAt: "2026-12-21T08:00:00Z" },
      d: { status: "roulette", updatedAt: "2026-12-21T08:00:00Z" },
    };

    const config: PlannerConfig = {
      ...createDefaultPlannerConfig(days),
      defaultWindow: { startMin: 660, endMin: 1020 }, // 11:00 AM - 5:00 PM
      timeMode: "finish_by",
      bufferMinutes: 30,
    };

    const result = optimizeSchedule([filmA, filmB, filmC, filmD], reviews, config);
    expect(result.scheduled).toHaveLength(4);
    expect(result.unscheduled).toHaveLength(0);

    const byId = new Map(result.scheduled.map((s) => [s.film.id, s]));
    expect(byId.get("a")?.slot.date).toBe("2027-01-26");
    expect(byId.get("b")?.slot.date).toBe("2027-01-25");
    expect(byId.get("c")?.slot.date).toBe("2027-01-27");
    expect(byId.get("d")?.slot.date).toBe("2027-01-26");
  });

  it("enforces finish_by vs start_before time boundary, transit buffer, and per-day overrides", () => {
    // 100-min film starting at 3:00 PM finishes at 4:40 PM
    const filmLate = makeFilm("late", "Late Afternoon", 100, 1, [
      { date: "2027-01-25", dayLabel: "Mon, Jan 25", timeLabel: "3:00 PM", hour: 15, venue: "Casey", isMatineePass: true },
    ]);
    // Back-to-back check: 90-min film at 11:00 AM ends at 12:30 PM; second at 12:45 PM only has 15m gap
    const film1 = makeFilm("f1", "First Film", 90, 2, [
      { date: "2027-01-26", dayLabel: "Tue, Jan 26", timeLabel: "11:00 AM", hour: 11, venue: "Casey", isMatineePass: true },
    ]);
    const film2 = makeFilm("f2", "Tight Followup", 90, 3, [
      { date: "2027-01-26", dayLabel: "Tue, Jan 26", timeLabel: "12:45 PM", hour: 12, venue: "Macky Auditorium", isMatineePass: true },
    ]);

    const reviews: Record<string, FilmReview> = {
      late: { status: "must_see", updatedAt: "2026-12-21T08:00:00Z" },
      f1: { status: "must_see", updatedAt: "2026-12-21T08:00:00Z" },
      f2: { status: "interested", updatedAt: "2026-12-21T08:00:00Z" },
    };

    // Window 11:00 AM - 4:00 PM (660..960), finish_by, 30m buffer
    const baseConfig: PlannerConfig = {
      ...createDefaultPlannerConfig(days),
      defaultWindow: { startMin: 660, endMin: 960 },
      timeMode: "finish_by",
      bufferMinutes: 30,
    };

    const resFinishBy = optimizeSchedule([filmLate, film1, film2], reviews, baseConfig);
    expect(resFinishBy.scheduled.map((s) => s.film.id)).toEqual(["f1"]);
    const unschedMap = new Map(resFinishBy.unscheduled.map((u) => [u.film.id, u]));
    expect(unschedMap.get("late")?.reason).toBe("outside_constraints");
    expect(unschedMap.get("f2")?.reason).toBe("conflict");
    expect(unschedMap.get("f2")?.conflictWith).toContain("First Film");

    // Switching to start_before + 15m buffer lets ALL 3 fit!
    const resStartBefore = optimizeSchedule([filmLate, film1, film2], reviews, {
      ...baseConfig,
      timeMode: "start_before",
      bufferMinutes: 15,
    });
    expect(resStartBefore.scheduled.map((s) => s.film.id).sort()).toEqual(["f1", "f2", "late"]);

    // Per-day override extending Mon to 5:00 PM lets filmLate fit even in finish_by mode
    const resOverride = optimizeSchedule([filmLate, film1, film2], reviews, {
      ...baseConfig,
      dayOverrides: { "2027-01-25": { startMin: 660, endMin: 1020 } },
    });
    expect(resOverride.scheduled.map((s) => s.film.id).sort()).toEqual(["f1", "late"]);
  });

  it("respects maxTotalTickets, maxPerDay, pinnedSlots, and excludedFilmIds", () => {
    const f1 = makeFilm("f1", "Top Must See", 90, 1, [
      { date: "2027-01-25", dayLabel: "Mon, Jan 25", timeLabel: "10:00 AM", hour: 10, venue: "Casey", isMatineePass: true },
    ]);
    const f2 = makeFilm("f2", "Second Pick", 90, 2, [
      { date: "2027-01-25", dayLabel: "Mon, Jan 25", timeLabel: "1:00 PM", hour: 13, venue: "Casey", isMatineePass: true },
    ]);
    const f3 = makeFilm("f3", "Third Pick", 90, 3, [
      { date: "2027-01-26", dayLabel: "Tue, Jan 26", timeLabel: "10:00 AM", hour: 10, venue: "Casey", isMatineePass: true },
      { date: "2027-01-27", dayLabel: "Wed, Jan 27", timeLabel: "2:00 PM", hour: 14, venue: "Boulder Theater", isMatineePass: true },
    ]);

    const reviews: Record<string, FilmReview> = {
      f1: { status: "must_see", updatedAt: "2026-12-21T08:00:00Z" },
      f2: { status: "interested", updatedAt: "2026-12-21T08:00:00Z" },
      f3: { status: "interested", updatedAt: "2026-12-21T08:00:00Z" },
    };

    const wedSlotId = makeSlotId("f3", f3.screeningSlots![1]);

    const config: PlannerConfig = {
      ...createDefaultPlannerConfig(days),
      maxTotalTickets: 2,
      maxPerDay: 1,
      pinnedSlots: { f3: wedSlotId },
      excludedFilmIds: ["f2"],
    };

    const result = optimizeSchedule([f1, f2, f3], reviews, config);
    expect(result.scheduled.map((s) => s.film.id).sort()).toEqual(["f1", "f3"]);
    const f3Scheduled = result.scheduled.find((s) => s.film.id === "f3");
    expect(f3Scheduled?.isPinned).toBe(true);
    expect(f3Scheduled?.slot.date).toBe("2027-01-27");

    expect(result.unscheduled).toHaveLength(1);
    expect(result.unscheduled[0].film.id).toBe("f2");
    expect(result.unscheduled[0].reason).toBe("excluded");
  });
});
