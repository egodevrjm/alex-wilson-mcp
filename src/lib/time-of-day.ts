/**
 * Who is likely to be awake and on their phone at a given story moment.
 *
 * Roster members carry a home base ("London / LA", "Los Angeles / global
 * music circuit"). The first place in it that maps to a time zone is treated
 * as where they are; anything unmapped is left neutral rather than guessed.
 */

const PLACE_ZONES: Record<string, string> = {
  london: "Europe/London",
  "south london": "Europe/London",
  uk: "Europe/London",
  manchester: "Europe/London",
  birmingham: "Europe/London",
  cotswolds: "Europe/London",
  oxfordshire: "Europe/London",
  dublin: "Europe/Dublin",
  ireland: "Europe/Dublin",
  paris: "Europe/Paris",
  france: "Europe/Paris",
  marseille: "Europe/Paris",
  "côte d'azur": "Europe/Paris",
  europe: "Europe/Paris",
  monaco: "Europe/Monaco",
  milan: "Europe/Rome",
  rome: "Europe/Rome",
  italy: "Europe/Rome",
  berlin: "Europe/Berlin",
  munich: "Europe/Berlin",
  madrid: "Europe/Madrid",
  barcelona: "Europe/Madrid",
  ibiza: "Europe/Madrid",
  copenhagen: "Europe/Copenhagen",
  vienna: "Europe/Vienna",
  lisbon: "Europe/Lisbon",
  athens: "Europe/Athens",
  mykonos: "Europe/Athens",
  "new york": "America/New_York",
  "washington dc": "America/New_York",
  boston: "America/New_York",
  baltimore: "America/New_York",
  atlanta: "America/New_York",
  miami: "America/New_York",
  "north carolina": "America/New_York",
  kentucky: "America/New_York",
  "united states": "America/New_York",
  "puerto rico": "America/Puerto_Rico",
  nashville: "America/Chicago",
  houston: "America/Chicago",
  texas: "America/Chicago",
  austin: "America/Chicago",
  "mexico city": "America/Mexico_City",
  idaho: "America/Boise",
  aspen: "America/Denver",
  la: "America/Los_Angeles",
  "los angeles": "America/Los_Angeles",
  "san francisco": "America/Los_Angeles",
  california: "America/Los_Angeles",
  "são paulo": "America/Sao_Paulo",
  brazil: "America/Sao_Paulo",
  lagos: "Africa/Lagos",
  accra: "Africa/Accra",
  johannesburg: "Africa/Johannesburg",
  amman: "Asia/Amman",
  beijing: "Asia/Shanghai",
  seoul: "Asia/Seoul",
  japan: "Asia/Tokyo",
  sydney: "Australia/Sydney",
  australia: "Australia/Sydney",
  melbourne: "Australia/Melbourne",
  "new zealand": "Pacific/Auckland",
};

export const DEFAULT_STORY_ZONE = "Europe/London";
/** Used for daylight-saving offsets when no story date is given. */
export const DEFAULT_STORY_DATE = "2025-08-01";

export function placeZone(base: string | undefined): string | null {
  for (const token of (base ?? "").split("/")) {
    const zone = PLACE_ZONES[token.trim().toLowerCase()];
    if (zone) return zone;
  }
  return null;
}

// Building a formatter is far slower than using one, so keep one per zone.
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(zone: string): Intl.DateTimeFormat {
  let format = formatters.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    formatters.set(zone, format);
  }
  return format;
}

function wallClock(instant: Date, zone: string) {
  const parts = formatter(zone).formatToParts(instant);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

function offsetMinutes(instant: Date, zone: string): number {
  const c = wallClock(instant, zone);
  return Math.round((Date.UTC(c.year, c.month - 1, c.day, c.hour, c.minute) - instant.getTime()) / 60000);
}

export function assertTimeZone(zone: string): void {
  try {
    formatter(zone);
  } catch {
    throw new Error(`Unknown time zone "${zone}". Use an IANA name such as Europe/London or America/New_York.`);
  }
}

/** The instant at which the wall clock in `zone` reads `date` `time`. */
export function zonedInstant(date: string, time: string, zone: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const first = offsetMinutes(new Date(guess), zone);
  let instant = guess - first * 60000;
  const second = offsetMinutes(new Date(instant), zone);
  if (second !== first) instant = guess - second * 60000;
  return new Date(instant);
}

export function localTime(instant: Date, zone: string): { hour: number; label: string } {
  const c = wallClock(instant, zone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return { hour: c.hour, label: `${pad(c.hour)}:${pad(c.minute)}` };
}

// Relative chance of being awake and on the phone, by local hour.
const AWAKE_BY_HOUR = [
  0.45, 0.25, 0.06, 0.06, 0.06, 0.06, 0.2, 0.45, 0.75, 1, 1, 1,
  1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.9, 0.7,
];

export function awakeFactor(hour: number): number {
  return AWAKE_BY_HOUR[((hour % 24) + 24) % 24];
}
