import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { parse } from "csv-parse/sync";

import { type CastRoom, selectCastCandidates } from "@/lib/cast";
import { PARTNER_ROOMS, type PartnerRoom, selectPartnerCandidates } from "@/lib/partners";

/**
 * draw_night_out: one mixed slate for a social scene, drawn across everything
 * the connector knows about who is in Alex's world: his close circles (with
 * who is away on the date), the Legacy and Summer House rosters, the Phoenix
 * Hollow elders, and the fictional cast pool. It exists because play tends to
 * cast every night from the handful of names already in the conversation.
 */

export const NIGHT_KINDS = ["pub", "dinner", "members_club", "club", "gig", "culture", "albury", "house_party", "seasonal", "football"] as const;
export type NightKind = (typeof NIGHT_KINDS)[number];
export const NIGHT_SIZES = { small: 6, medium: 10, big: 16 } as const;
export type NightSize = keyof typeof NIGHT_SIZES;

type Source = "close" | "legacy" | "summer_house" | "cast" | "elders";

/** Share of the slate from each source, by kind of night. */
const MIX: Record<NightKind, Record<Source, number>> = {
  pub: { close: 0.7, legacy: 0.1, summer_house: 0, cast: 0.2, elders: 0 },
  dinner: { close: 0.45, legacy: 0.2, summer_house: 0.1, cast: 0.2, elders: 0.05 },
  members_club: { close: 0.3, legacy: 0.3, summer_house: 0.2, cast: 0.2, elders: 0 },
  club: { close: 0.4, legacy: 0.1, summer_house: 0.25, cast: 0.25, elders: 0 },
  gig: { close: 0.45, legacy: 0.1, summer_house: 0.15, cast: 0.3, elders: 0 },
  culture: { close: 0.3, legacy: 0.25, summer_house: 0.1, cast: 0.25, elders: 0.1 },
  albury: { close: 0.4, legacy: 0.2, summer_house: 0.2, cast: 0.2, elders: 0 },
  house_party: { close: 0.35, legacy: 0.3, summer_house: 0.15, cast: 0.2, elders: 0 },
  seasonal: { close: 0.35, legacy: 0.2, summer_house: 0.25, cast: 0.2, elders: 0 },
  football: { close: 0.75, legacy: 0.05, summer_house: 0, cast: 0.2, elders: 0 },
};

const CAST_ROOM: Record<NightKind, CastRoom> = {
  pub: "pub",
  dinner: "dinner_party",
  members_club: "mayfair_club",
  club: "east_london_club",
  gig: "gig",
  culture: "art_opening",
  albury: "dinner_party",
  house_party: "dinner_party",
  seasonal: "summer_season",
  football: "football_match",
};

interface CirclePerson {
  id: string;
  name: string;
  full_name?: string;
  circles: string[];
  based: string;
  cities: string[];
  nights: NightKind[];
  away: { from: string; to: string | null; where: string; why: string }[];
  note: string;
  under_18?: boolean;
  adult_nights?: NightKind[];
  born?: string;
}

interface RosterRow {
  roster_id: string;
  entity_id: string;
  display_name: string;
  kind: string;
  anchor_or_lane: string;
  speaking_or_visibility_weight: string;
  base_or_region: string;
  fictionalised_voice_register: string;
  use_boundary: string;
}

let circleCache: CirclePerson[] | null = null;
let rosterCache: RosterRow[] | null = null;

function loadCircle(): CirclePerson[] {
  if (!circleCache) {
    circleCache = (JSON.parse(readFileSync(path.join(process.cwd(), "data", "close_circle.json"), "utf8")) as { people: CirclePerson[] }).people;
  }
  return circleCache;
}

function loadRosters(): RosterRow[] {
  if (!rosterCache) {
    rosterCache = parse(readFileSync(path.join(process.cwd(), "data", "roster_memberships.csv"), "utf8"), {
      columns: true,
      skip_empty_lines: true,
    }) as RosterRow[];
  }
  return rosterCache;
}

function normalize(value: string): string {
  return value.normalize("NFKD").replace(/[̀-ͯ]/g, "").trim().toLocaleLowerCase("en-GB");
}

function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let index = 0; index < seed.length; index += 1) {
    h = Math.imul(h ^ seed.charCodeAt(index), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function weightedPick<T>(items: { item: T; weight: number }[], count: number, random: () => number): T[] {
  const pool = items.filter((entry) => entry.weight > 0);
  const picked: T[] = [];
  while (picked.length < count && pool.length) {
    const sum = pool.reduce((acc, entry) => acc + entry.weight, 0);
    let roll = random() * sum;
    let index = pool.length - 1;
    for (let i = 0; i < pool.length; i += 1) {
      roll -= pool[i].weight;
      if (roll <= 0) {
        index = i;
        break;
      }
    }
    picked.push(pool[index].item);
    pool.splice(index, 1);
  }
  return picked;
}

function awayOn(person: CirclePerson, date: string) {
  return person.away.find((window) => date >= window.from && (window.to === null || date <= window.to));
}

const WEIGHT: Record<string, number> = { active: 3, moderate: 2, occasional: 1.5, rare: 1, background: 0.3 };

export interface NightOutInput {
  kind: NightKind;
  size?: NightSize;
  storyDate?: string;
  city?: string;
  exclude?: string[];
  includePartner?: boolean;
  /** Names of under-18s in the data who have turned eighteen in play. */
  turned18?: string[];
  seed?: string;
}

export function drawNightOut(input: NightOutInput) {
  const date = input.storyDate ?? "2025-08-13";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`story_date must be YYYY-MM-DD, got ${date}`);
  const city = input.city ?? "London";
  const cityKey = normalize(city);
  const size = NIGHT_SIZES[input.size ?? "medium"];
  const seed = input.seed ?? randomUUID();
  const random = seededRandom(`night:${seed}`);
  const excluded = new Set((input.exclude ?? []).map(normalize));
  const isExcluded = (...names: (string | undefined)[]) => names.some((name) => name && excluded.has(normalize(name)));
  const mix = MIX[input.kind];
  const want = (source: Source) => Math.round(size * mix[source]);

  // Close circles: who is in this city on this date, weighted to the people
  // this kind of night belongs to, and spread across circles.
  // Under-18s join only the kinds of night their record allows (George: the
  // football and events at Albury).
  const adultNow = new Set((input.turned18 ?? []).map(normalize));
  const circle = loadCircle()
    .map((person) =>
      person.under_18 &&
      ((person.born && date >= `${Number(person.born.slice(0, 4)) + 18}${person.born.slice(4)}`) ||
        adultNow.has(normalize(person.name)) ||
        (person.full_name && adultNow.has(normalize(person.full_name))))
        ? { ...person, under_18: false, nights: person.adult_nights ?? person.nights }
        : person,
    )
    .filter((person) => !person.under_18 || person.nights.includes(input.kind));
  const away: { name: string; where: string; why: string }[] = [];
  const around: CirclePerson[] = [];
  for (const person of circle) {
    const window = awayOn(person, date);
    const here = window ? normalize(window.where).includes(cityKey) : person.cities.some((candidate) => normalize(candidate) === cityKey) || normalize(person.based).includes(cityKey);
    if (here) around.push(person);
    else away.push({ name: person.name, where: window?.where ?? person.based, why: window?.why ?? "Based there" });
  }
  const closeWanted = Math.max(want("close"), 1);
  const closePicked: CirclePerson[] = [];
  const circleCount = new Map<string, number>();
  const candidates = around.filter((person) => !isExcluded(person.name, person.full_name, person.id));
  while (closePicked.length < closeWanted) {
    const remaining = candidates.filter((person) => !closePicked.includes(person));
    if (!remaining.length) break;
    const [pick] = weightedPick(
      remaining.map((person) => ({
        item: person,
        weight: (person.nights.includes(input.kind) ? 3 : person.under_18 ? 0 : 0.5) / (1 + Math.max(...person.circles.map((name) => circleCount.get(name) ?? 0))),
      })),
      1,
      random,
    );
    closePicked.push(pick);
    for (const name of pick.circles) circleCount.set(name, (circleCount.get(name) ?? 0) + 1);
  }
  const closeNames = new Set(loadCircle().flatMap((person) => [normalize(person.name), ...(person.full_name ? [normalize(person.full_name)] : [])]));

  // The wider real circuit, from the rosters.
  const rosterDraw = (rosterId: string, count: number) => {
    if (count <= 0) return [];
    const seen = new Set<string>();
    const rows = loadRosters().filter((row) => {
      if (row.roster_id !== rosterId || row.entity_id === "entity_alex_wilson") return false;
      if (/minor|young-person/i.test(row.use_boundary) || /do not render as a speaking/i.test(row.use_boundary)) return false;
      if (closeNames.has(normalize(row.display_name))) return false;
      if (isExcluded(row.display_name, row.entity_id)) return false;
      if (seen.has(row.entity_id)) return false;
      seen.add(row.entity_id);
      return true;
    });
    return weightedPick(
      rows.map((row) => ({
        item: row,
        weight: (WEIGHT[normalize(row.speaking_or_visibility_weight)] ?? 1) * (normalize(row.base_or_region).includes(cityKey) ? 4 : /global/i.test(row.base_or_region) ? 1 : 0.25),
      })),
      count,
      random,
    ).map((row) => ({
      entity_id: row.entity_id,
      name: row.display_name,
      kind: row.kind,
      lane: row.anchor_or_lane,
      base: row.base_or_region,
      voice: row.fictionalised_voice_register,
      use_boundary: row.use_boundary,
    }));
  };
  const legacy = rosterDraw("legacy_100", want("legacy"));
  const legacyIds = new Set(legacy.map((row) => row.entity_id));
  const summerHouse = rosterDraw("summer_house_125", want("summer_house")).filter((row) => !legacyIds.has(row.entity_id));
  const elders = rosterDraw("phoenix_hollow_100", want("elders"));

  // Fictional people who can come back: the cast pool.
  const castIds = (input.exclude ?? []).filter((value) => value.startsWith("cast_"));
  const cast = want("cast") > 0 ? selectCastCandidates({ roomTag: CAST_ROOM[input.kind], city, storyDate: date, count: want("cast"), excludeIds: castIds, seed: `${seed}:cast` }).candidates : [];

  const partnerRoom = CAST_ROOM[input.kind] as string;
  const partner =
    input.includePartner && (PARTNER_ROOMS as readonly string[]).includes(partnerRoom)
      ? selectPartnerCandidates({
          roomTag: partnerRoom as PartnerRoom,
          city,
          storyDate: date,
          count: 2,
          excludeIds: (input.exclude ?? []).filter((value) => value.startsWith("partner_")),
          seed: `${seed}:partner`,
        }).candidates
      : undefined;

  return {
    kind: input.kind,
    city,
    story_date: date,
    seed,
    how_to_use:
      "One suggested mix for this night, drawn across all of Alex's circles, the Legacy and Summer House rosters and the fictional cast pool. " +
      "It is a starting cast, not attendance: use most of it, add anyone the scene already has, and check the run's own record for anything play has changed (who is away, who has fallen out, who he is seeing). " +
      "Real people are fictionalised public-social cameos only. Pass the names and ids from the last two scenes in exclude next time so the cast rotates.",
    close_circle: closePicked.map((person) => ({ id: person.id, name: person.full_name ?? person.name, circles: person.circles, based: person.based, note: person.note, ...(person.under_18 ? { under_18: true } : {}) })),
    not_around: away,
    legacy,
    summer_house: summerHouse,
    ...(elders.length ? { phoenix_hollow_elders: elders } : {}),
    cast_pool: cast,
    ...(partner ? { partner_candidates: partner } : {}),
    counts: { close_circle: closePicked.length, legacy: legacy.length, summer_house: summerHouse.length, elders: elders.length, cast_pool: cast.length },
  };
}
