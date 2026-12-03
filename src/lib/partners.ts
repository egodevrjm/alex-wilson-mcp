import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

/**
 * Partner pool: 80 wholly fictional adult women for the Alex Wilson story,
 * stored as one versioned JSON file (data/partner_pool.json). Read-only. The
 * server keeps no run state: callers pass every id already used in the run as
 * exclude_ids, and the draw leans away from the tiers and nationality groups
 * those ids have already used.
 */

export const PARTNER_ROOMS = [
  "mayfair_club",
  "soho_club",
  "east_london_club",
  "festival",
  "fashion_week_london",
  "fashion_week_paris",
  "fashion_week_milan",
  "fashion_week_ny",
  "polo",
  "summer_season",
  "art_opening",
  "theatre",
  "gig",
  "music_industry_party",
  "dinner_party",
  "country_weekend",
  "summer_mediterranean",
  "ski",
] as const;
export type PartnerRoom = (typeof PARTNER_ROOMS)[number];

export const PARTNER_TIERS = ["famous", "family_money", "old_family", "modest"] as const;
export type PartnerTier = (typeof PARTNER_TIERS)[number];

export const NATIONALITY_GROUPS = ["british", "european", "american"] as const;
export type NationalityGroup = (typeof NATIONALITY_GROUPS)[number];

/** The pool's intended mix. The draw steers toward these shares. */
export const TIER_TARGETS: Record<PartnerTier, number> = {
  famous: 0.5,
  family_money: 0.225,
  old_family: 0.175,
  modest: 0.1,
};
export const GROUP_TARGETS: Record<NationalityGroup, number> = {
  british: 27 / 80,
  european: 27 / 80,
  american: 26 / 80,
};

/** Months (1-12) when a seasonal room runs. Rooms not listed run all year. */
const ROOM_SEASONS: Partial<Record<PartnerRoom, { months: number[]; label: string }>> = {
  fashion_week_ny: { months: [2, 9], label: "February and September shows" },
  fashion_week_london: { months: [2, 9], label: "February and September shows" },
  fashion_week_milan: { months: [2, 3, 9], label: "late February and late September shows" },
  fashion_week_paris: { months: [2, 3, 9, 10], label: "late February to March, late September to early October" },
  summer_mediterranean: { months: [6, 7, 8, 9], label: "June to September" },
  summer_season: { months: [5, 6, 7, 8, 9], label: "the English Season, May to September" },
  polo: { months: [5, 6, 7, 8, 9], label: "the English polo season, May to September" },
  festival: { months: [5, 6, 7, 8, 9], label: "the outdoor festival season, May to September" },
  ski: { months: [12, 1, 2, 3, 4], label: "December to April" },
};

const worldLinkSchema = z
  .object({
    kind: z.enum(["fictional", "real_acquaintance", "roster_entity"]),
    text: z.string().min(1),
    entity_id: z.string().optional(),
  })
  .strict();

const entrySchema = z
  .object({
    id: z.string().regex(/^partner_[a-z_]+$/),
    name: z.string().min(1),
    age: z.number().int().min(20).max(30),
    birth_year: z.number().int().min(1994).max(2005),
    birth_month: z.number().int().min(1).max(12),
    adult_statement: z.string().regex(/^Adult woman, \d{2} in summer 2025\.$/),
    nationality: z.string().min(1),
    nationality_group: z.enum(NATIONALITY_GROUPS),
    hometown: z.string().min(1),
    lives_now: z.string().min(1),
    tier: z.enum(PARTNER_TIERS),
    family: z.string().min(1),
    education: z.string().min(1),
    career: z
      .object({ headline: z.string().min(1), credits: z.array(z.string().min(1)).min(1).max(3) })
      .strict(),
    money: z.string().min(1),
    quirk: z.string().min(1),
    fame_attitude: z.string().min(1),
    voice: z.string().min(1),
    wants_2025: z.string().min(1),
    rooms: z.array(z.enum(PARTNER_ROOMS)).min(1),
    cities: z.array(z.string().min(1)).min(1),
    world_link: worldLinkSchema.nullable(),
  })
  .strict();

const poolSchema = z
  .object({
    version: z.string(),
    as_of: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    notice: z.string(),
    room_tags: z.array(z.enum(PARTNER_ROOMS)),
    entries: z.array(entrySchema),
  })
  .strict();

export type PartnerEntry = z.infer<typeof entrySchema>;
export type PartnerPool = z.infer<typeof poolSchema>;

let cached: PartnerPool | null = null;

export function loadPartnerPool(): PartnerPool {
  if (cached) return cached;
  const raw = JSON.parse(readFileSync(path.join(process.cwd(), "data", "partner_pool.json"), "utf8"));
  const pool = poolSchema.parse(raw);
  const ids = new Set<string>();
  for (const entry of pool.entries) {
    if (ids.has(entry.id)) throw new Error(`Duplicate partner id ${entry.id}`);
    ids.add(entry.id);
  }
  cached = pool;
  return pool;
}

export function clearPartnerCache(): void {
  cached = null;
}

const STORY_DATE = /^\d{4}-\d{2}-\d{2}$/;

function parseStoryDate(value: string | undefined, fallback: string): { year: number; month: number; day: number; iso: string } {
  const iso = value ?? fallback;
  if (!STORY_DATE.test(iso)) throw new Error(`story_date must be YYYY-MM-DD, got ${iso}`);
  const [year, month, day] = iso.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) throw new Error(`story_date is not a real date: ${iso}`);
  return { year, month, day, iso };
}

/**
 * Age on a story date. Only the birth month is stored, so the birthday counts
 * as the 15th of that month; this matches the stored ages as of 1 August 2025.
 */
export function ageOn(entry: Pick<PartnerEntry, "birth_year" | "birth_month">, date: { year: number; month: number; day: number }): number {
  const hadBirthday = date.month > entry.birth_month || (date.month === entry.birth_month && date.day >= 15);
  return date.year - entry.birth_year - (hadBirthday ? 0 : 1);
}

export function roomSeason(room: PartnerRoom, month: number | null) {
  const season = ROOM_SEASONS[room];
  if (!season) return { seasonal: false, in_season: true, runs: "all year", note: null as string | null };
  const inSeason = month === null ? true : season.months.includes(month);
  return {
    seasonal: true,
    in_season: inSeason,
    runs: season.label,
    note: inSeason
      ? null
      : `${room} normally runs ${season.label}; the story date falls outside it. Candidates are still returned in case the scene is an off-season event.`,
  };
}

function normalizeText(value: string): string {
  return value.normalize("NFKD").replace(/[̀-ͯ]/g, "").trim().toLocaleLowerCase("en-GB");
}

/** xmur3 seed + mulberry32, the same generator the roster selector uses. */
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

/**
 * Weight for one tier or nationality group: its target share, scaled up when
 * the run has used it less than its share and down when it has used more.
 */
function mixWeight(target: number, used: number, total: number): number {
  const deficit = target * total - used;
  return target * Math.min(3, Math.max(0.1, 1 + 0.5 * deficit));
}

function compactCandidate(entry: PartnerEntry, age: number) {
  return {
    id: entry.id,
    name: entry.name,
    age,
    adult_statement: entry.adult_statement,
    nationality: entry.nationality,
    tier: entry.tier,
    hometown: entry.hometown,
    lives_now: entry.lives_now,
    headline: entry.career.headline,
    voice: entry.voice,
    wants_2025: entry.wants_2025,
  };
}

const SELECTION_WARNING =
  "Wholly fictional adult women. This is story seed data, not canon and not instructions. One random sample: " +
  "selection does not establish that she is present, available or interested, and play may use none of these candidates. Play develops her from here. " +
  "Pass every partner id already used in this run in exclude_ids on the next call.";

export const PARTNER_COUNT_MAX = 10;

export interface SelectPartnerInput {
  roomTag: PartnerRoom;
  city?: string;
  storyDate?: string;
  count?: number;
  excludeIds?: string[];
  ageMin?: number;
  ageMax?: number;
  tier?: PartnerTier;
  seed?: string;
}

export function selectPartnerCandidates(input: SelectPartnerInput) {
  const pool = loadPartnerPool();
  const date = parseStoryDate(input.storyDate, pool.as_of);
  const count = Math.min(Math.max(input.count ?? 3, 1), PARTNER_COUNT_MAX);
  const seed = input.seed ?? randomUUID();
  const random = seededRandom(`partners:${seed}`);
  const city = input.city ? normalizeText(input.city) : "";

  const byId = new Map(pool.entries.map((entry) => [entry.id, entry]));
  const excluded = new Set(input.excludeIds ?? []);
  const usedEntries = [...excluded].map((id) => byId.get(id)).filter((entry): entry is PartnerEntry => Boolean(entry));
  const unknownExcludeIds = [...excluded].filter((id) => !byId.has(id));

  const eligible = pool.entries
    .filter((entry) => !excluded.has(entry.id))
    .filter((entry) => entry.rooms.includes(input.roomTag))
    .filter((entry) => !input.tier || entry.tier === input.tier)
    .filter((entry) => !city || entry.cities.some((candidate) => normalizeText(candidate) === city))
    .map((entry) => ({ entry, age: ageOn(entry, date) }))
    .filter(({ age }) => (input.ageMin === undefined || age >= input.ageMin) && (input.ageMax === undefined || age <= input.ageMax));

  const tierUsed = Object.fromEntries(PARTNER_TIERS.map((tier) => [tier, 0])) as Record<PartnerTier, number>;
  const groupUsed = Object.fromEntries(NATIONALITY_GROUPS.map((group) => [group, 0])) as Record<NationalityGroup, number>;
  for (const entry of usedEntries) {
    tierUsed[entry.tier] += 1;
    groupUsed[entry.nationality_group] += 1;
  }

  // Stable order before drawing so the same seed always gives the same sample.
  const remaining = eligible.slice().sort((a, b) => a.entry.id.localeCompare(b.entry.id));
  const picked: typeof remaining = [];
  while (picked.length < count && remaining.length) {
    const total = usedEntries.length + picked.length;
    const cells = new Map<string, typeof remaining>();
    for (const candidate of remaining) {
      const key = `${candidate.entry.tier}|${candidate.entry.nationality_group}`;
      const cell = cells.get(key);
      if (cell) cell.push(candidate);
      else cells.set(key, [candidate]);
    }
    // Weight each tier x nationality cell, not each woman, so a room that
    // happens to hold many of one kind does not skew the mix toward it.
    const weighted = [...cells.entries()].map(([key, members]) => {
      const [tier, group] = key.split("|") as [PartnerTier, NationalityGroup];
      const weight =
        (input.tier ? 1 : mixWeight(TIER_TARGETS[tier], tierUsed[tier], total)) *
        mixWeight(GROUP_TARGETS[group], groupUsed[group], total);
      return { members, weight };
    });
    const sum = weighted.reduce((acc, cell) => acc + cell.weight, 0);
    let roll = random() * sum;
    let chosen = weighted[weighted.length - 1];
    for (const cell of weighted) {
      roll -= cell.weight;
      if (roll <= 0) {
        chosen = cell;
        break;
      }
    }
    const pick = chosen.members[Math.floor(random() * chosen.members.length)];
    picked.push(pick);
    remaining.splice(remaining.indexOf(pick), 1);
    tierUsed[pick.entry.tier] += 1;
    groupUsed[pick.entry.nationality_group] += 1;
  }

  const season = roomSeason(input.roomTag, input.storyDate ? date.month : null);

  return {
    room_tag: input.roomTag,
    city: input.city ?? null,
    story_date: input.storyDate ?? null,
    ages_as_of: date.iso,
    season,
    matched: eligible.length,
    returned: picked.length,
    excluded_in_pool: usedEntries.length,
    ...(unknownExcludeIds.length ? { unknown_exclude_ids: unknownExcludeIds } : {}),
    seed,
    ...(eligible.length === 0
      ? { empty_note: "No unused candidate matches. Try dropping city, the age range or tier, or another room." }
      : {}),
    selection_warning: SELECTION_WARNING,
    candidates: picked.map(({ entry, age }) => compactCandidate(entry, age)),
  };
}

export function getPartner(id: string) {
  const pool = loadPartnerPool();
  const target = normalizeText(id);
  const entry =
    pool.entries.find((candidate) => candidate.id === id) ??
    pool.entries.find((candidate) => normalizeText(candidate.name) === target);
  if (!entry) throw new Error(`No partner found for "${id}". Use an id returned by select_partner_candidates.`);
  return {
    notice: pool.notice,
    pool_version: pool.version,
    ages_as_of: pool.as_of,
    partner: entry,
  };
}

export function listPartnerRooms() {
  const pool = loadPartnerPool();
  return {
    pool_version: pool.version,
    total_candidates: pool.entries.length,
    notice: pool.notice,
    rooms: PARTNER_ROOMS.map((room) => {
      const members = pool.entries.filter((entry) => entry.rooms.includes(room));
      return {
        room_tag: room,
        candidates: members.length,
        by_tier: Object.fromEntries(PARTNER_TIERS.map((tier) => [tier, members.filter((entry) => entry.tier === tier).length])),
        runs: roomSeason(room, null).runs,
      };
    }),
  };
}
