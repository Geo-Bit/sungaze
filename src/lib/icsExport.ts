import type { FilmReview } from "../types/film.ts";
import { formatMinutesToTime, type ScheduledItem } from "./scheduler.ts";

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function formatIcsLocalDateTime(isoDate: string, minutesFromMidnight: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 0, minutesFromMidnight, 0));
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}` +
    `T${pad(dt.getUTCHours())}${pad(dt.getUTCMinutes())}00`
  );
}

function formatUtcStamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

export function buildIcsFilename(date: Date = new Date()): string {
  return `sungaze-sundance-2027-schedule-${date.toISOString().slice(0, 10)}.ics`;
}

export function generateScheduleIcs(
  scheduled: ScheduledItem[],
  reviews: Record<string, FilmReview>,
  now: Date = new Date(),
): string {
  const stamp = formatUtcStamp(now);
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sungaze//Sundance 2027 Schedule Planner//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Sungaze · Sundance 2027 Schedule",
    "X-WR-TIMEZONE:America/Denver",
    "BEGIN:VTIMEZONE",
    "TZID:America/Denver",
    "BEGIN:STANDARD",
    "DTSTART:19701101T020000",
    "TZOFFSETFROM:-0600",
    "TZOFFSETTO:-0700",
    "TZNAME:MST",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];

  for (const item of scheduled) {
    const isRoulette = item.status === "roulette";
    const prefix =
      item.status === "must_see"
        ? "★ "
        : isRoulette
          ? "🎲 Blind Roulette: "
          : "✓ ";
    const summary = `${prefix}${item.film.name} (Sundance 2027)`;
    const location = item.slot.venue
      ? `${item.slot.venue}, Boulder, CO`
      : "Boulder, CO";
    const note = reviews[item.film.id]?.note?.trim();

    const descParts: string[] = [
      `Section: ${item.film.sections.join(", ")}`,
      `Runtime: ${item.film.runtime} min`,
      ...(item.slot.isMatineePass ? ["Matinee Pass eligible"] : []),
      ...(note ? [`Note: ${note}`] : []),
    ];

    if (isRoulette) {
      descParts.push("Blind Roulette wildcard — details hidden to avoid spoilers!");
    } else if (item.film.shortDescription) {
      descParts.push("", item.film.shortDescription);
    }
    if (item.film.url) {
      descParts.push("", item.film.url);
    }

    const uid = `${item.slotId.replace(/[^a-zA-Z0-9-]/g, "-")}@sungaze.sundance2027`;
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(
      `DTSTART;TZID=America/Denver:${formatIcsLocalDateTime(item.slot.date, item.startMin)}`,
    );
    lines.push(
      `DTEND;TZID=America/Denver:${formatIcsLocalDateTime(item.slot.date, item.endMin)}`,
    );
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`LOCATION:${escapeIcsText(location)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`);
    if (item.film.url) {
      lines.push(`URL:${item.film.url}`);
    }
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

export function formatItineraryText(
  scheduled: ScheduledItem[],
  reviews: Record<string, FilmReview>,
): string {
  if (scheduled.length === 0) {
    return "SUNGAZE · Sundance 2027 Schedule\n\nNo screenings scheduled yet.";
  }

  const byDay = new Map<string, { label: string; items: ScheduledItem[] }>();
  for (const item of scheduled) {
    const existing = byDay.get(item.slot.date);
    if (existing) {
      existing.items.push(item);
    } else {
      byDay.set(item.slot.date, { label: item.slot.dayLabel, items: [item] });
    }
  }

  const lines: string[] = [
    `SUNGAZE · Sundance 2027 Schedule (${scheduled.length} screenings)`,
    "",
  ];

  for (const { label, items } of byDay.values()) {
    lines.push(`${label}`);
    for (const item of items) {
      const icon =
        item.status === "must_see"
          ? "★"
          : item.status === "roulette"
            ? "🎲"
            : "✓";
      const timeRange = `${formatMinutesToTime(item.startMin)} – ${formatMinutesToTime(item.endMin)}`;
      const venue = item.slot.venue ? ` · ${item.slot.venue}` : "";
      const matinee = item.slot.isMatineePass ? " [☀ Matinee]" : "";
      const note = reviews[item.film.id]?.note?.trim();
      lines.push(
        `  ${timeRange}  ${icon} ${item.film.name}${venue}${matinee}${note ? ` — "${note}"` : ""}`,
      );
    }
    lines.push("");
  }

  return lines.join("\n").trim();
}
