import { describe, expect, it } from "vitest";
import type { EnrichedFilm, FilmReview } from "../src/types/film.ts";
import type { ScheduledItem } from "../src/lib/scheduler.ts";
import { formatItineraryText, generateScheduleIcs } from "../src/lib/icsExport.ts";

const makeFilm = (id: string, name: string, synopsis: string): EnrichedFilm => ({
  id,
  name,
  url: `https://festival.sundance.org/program/film/${id}`,
  sections: ["Premieres"],
  category: "feature",
  formats: ["Film", "Feature"],
  genres: ["Drama"],
  interests: [],
  accessibility: [],
  runtime: 96,
  country: "United States",
  language: "English",
  year: "2027",
  availableOnline: false,
  hasMatinee: true,
  creatorRole: "Director",
  directors: [{ name: "Secret Director", previousWorks: [] }],
  cast: ["Famous Star"],
  castMembers: [],
  additionalCast: [],
  keyCrew: [],
  shortDescription: synopsis,
  fullDescription: synopsis,
  stillImage: "",
  stillImages: [],
  trailer: null,
  directorVibeTrailer: null,
  meetTheArtist: null,
  priorityScore: 75,
  priorityRank: 1,
  priorityBreakdown: { section: 45, pedigree: 15, buzz: 10, readiness: 5 },
});

describe("ICS calendar & text itinerary export", () => {
  const scheduled: ScheduledItem[] = [
    {
      film: makeFilm("f1", "Kate Might Die", "Cancer runner dark comedy"),
      status: "must_see",
      slotId: "f1|2027-01-27|930",
      slot: {
        date: "2027-01-27",
        dayLabel: "Wed, Jan 27",
        timeLabel: "3:30 PM",
        hour: 15,
        venue: "Boulder Theater",
        isMatineePass: true,
      },
      startMin: 930,
      endMin: 1026,
      isPinned: true,
      pinnedConflict: false,
      eligibleSlotCount: 2,
    },
    {
      film: makeFilm("f2", "Mystery Film", "TOP SECRET SPOILER SYNOPSIS"),
      status: "roulette",
      slotId: "f2|2027-01-28|720",
      slot: {
        date: "2027-01-28",
        dayLabel: "Thu, Jan 28",
        timeLabel: "12:00 PM",
        hour: 12,
        venue: "Casey",
        isMatineePass: true,
      },
      startMin: 720,
      endMin: 816,
      isPinned: false,
      pinnedConflict: false,
      eligibleSlotCount: 1,
    },
  ];

  const reviews: Record<string, FilmReview> = {
    f1: { status: "must_see", note: "Get seats early", updatedAt: "2026-12-21T08:00:00Z" },
    f2: { status: "roulette", updatedAt: "2026-12-21T08:00:00Z" },
  };

  it("generates RFC 5545 VCALENDAR with America/Denver times and spoiler-free Blind Roulette events", () => {
    const ics = generateScheduleIcs(scheduled, reviews);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("END:VCALENDAR");
    expect(ics).toContain("TZID:America/Denver");
    expect(ics).toContain("DTSTART;TZID=America/Denver:20270127T153000");
    expect(ics).toContain("DTEND;TZID=America/Denver:20270127T170600");
    expect(ics).toContain("LOCATION:Boulder Theater\\, Boulder\\, CO");
    expect(ics).toContain("SUMMARY:★ Kate Might Die (Sundance 2027)");
    expect(ics).toContain("Get seats early");
    expect(ics).toContain("SUMMARY:🎲 Blind Roulette: Mystery Film (Sundance 2027)");
    // Blind Roulette must stay completely spoiler-free
    expect(ics).not.toContain("TOP SECRET SPOILER SYNOPSIS");
    expect(ics).not.toContain("Secret Director");
    expect(ics).not.toContain("Famous Star");
  });

  it("formats human-readable day-by-day text itinerary while keeping Blind Roulette spoiler-free", () => {
    const text = formatItineraryText(scheduled, reviews);
    expect(text).toContain("Wed, Jan 27");
    expect(text).toContain("3:30 PM – 5:06 PM");
    expect(text).toContain("Kate Might Die");
    expect(text).toContain("Boulder Theater");
    expect(text).toContain("Thu, Jan 28");
    expect(text).toContain("Mystery Film");
    expect(text).not.toContain("TOP SECRET SPOILER SYNOPSIS");
  });
});
