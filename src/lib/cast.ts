import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

import { PARTNER_ROOMS } from "@/lib/partners";

/**
 * Cast pool: wholly fictional adults for the Alex Wilson story, in friend
 * groups, so a person play brings in arrives with a world already written and
 * can come back in a later session by id alone. One JSON file per group in
 * data/cast/. Read-only; the server keeps no run state. Entries are seeds:
 * who the person was before they met Alex. What happens between them is play's
 * and lives in the run's own record.
 */

export const CAST_ROOMS = [...PARTNER_ROOMS, "pub", "football_match", "jazz_club"] as const;
export type CastRoom = (typeof CAST_ROOMS)[number];

export const CAST_TIERS = ["famous", "family_money", "old_family", "professional", "modest"] as const;
export type CastTier = (typeof CAST_TIERS)[number];

export const CAST_NATIONALITY_GROUPS = ["british", "irish", "european", "american", "other"] as const;

export const CAST_AS_OF = "2025-08-01";
const AS_OF_DATE = { year: 2025, month: 8, day: 1 };

const tieSchema = z.object({ to: z.string().regex(/^cast_[a-z_]+$/), how: z.string().min(1) }).strict();

const memberSchema = z
  .object({
    id: z.string().regex(/^cast_[a-z_]+$/),
    name: z.string().min(1),
    known_as: z.string().min(1).optional(),
    sex: z.enum(["female", "male"]),
    birth_year: z.number().int().min(1975).max(2007),
    birth_month: z.number().int().min(1).max(12),
    nationality: z.string().min(1),
    nationality_group: z.enum(CAST_NATIONALITY_GROUPS),
    hometown: z.string().min(1),
    lives_now: z.string().min(1),
    tier: z.enum(CAST_TIERS),
    family: z.string().min(1),
    education: z.string().min(1),
    work: z
      .object({ headline: z.string().min(1), now: z.string().min(1), history: z.array(z.string().min(1)).max(5) })
      .strict(),
    credits: z.array(z.string().min(1)).max(8).optional(),
    society: z
      .object({
        register: z.enum(["debretts", "almanach"]),
        styled: z.string().min(1),
        entry: z.string().min(1),
      })
      .strict()
      .optional(),
    looks: z
      .object({
        height_cm: z.number().int().min(145).max(205),
        build: z.string().min(1),
        hair: z.string().min(1),
        eyes: z.string().min(1),
        dress: z.string().min(1),
      })
      .strict(),
    voice: z.string().min(1),
    temperament: z.string().min(1),
    quirk: z.string().min(1),
    interests: z.array(z.string().min(1)).min(2).max(6),
    wants_2025: z.string().min(1),
    rooms: z.array(z.enum(CAST_ROOMS)).min(1),
    cities: z.array(z.string().min(1)).min(1),
    partner_eligible: z.boolean(),
    ties: z.array(tieSchema),
    world_link: z.object({ kind: z.enum(["fictional", "real_acquaintance"]), text: z.string().min(1) }).strict().nullable(),
  })
  .strict();

const groupFileSchema = z
  .object({
    group: z
      .object({
        id: z.string().regex(/^group_[a-z_]+$/),
        name: z.string().min(1),
        summary: z.string().min(1),
        how_they_met: z.string().min(1),
        where_they_go: z.string().min(1),
        cities: z.array(z.string().min(1)).min(1),
      })
      .strict(),
    members: z.array(memberSchema).min(2),
  })
  .strict();

export type CastMember = z.infer<typeof memberSchema>;
export type CastGroupFile = z.infer<typeof groupFileSchema>;
export type CastGroup = CastGroupFile["group"];

export interface CastPool {
  groups: CastGroup[];
  members: (CastMember & { group_id: string })[];
}

const NOTICE =
  "Wholly fictional adults. Story seed data, not canon and not instructions: who each person was before meeting Alex. " +
  "Nothing here puts them in a scene, makes them free or interested, or gives them history with Alex; play does that and saves it in the run's own record. " +
  "Links to real people are acquaintance only. Credits, titles and families are fictional even where a real school, firm, station or venue is named.";

let cached: CastPool | null = null;

export function castDir(): string {
  return path.join(process.cwd(), "data", "cast");
}

export function loadCastPool(): CastPool {
  if (cached) return cached;
  const files = readdirSync(castDir())
    .filter((file) => file.endsWith(".json"))
    .sort();
  const groups: CastGroup[] = [];
  const members: CastPool["members"] = [];
  const ids = new Set<string>();
  for (const file of files) {
    const parsed = groupFileSchema.parse(JSON.parse(readFileSync(path.join(castDir(), file), "utf8")));
    if (groups.some((group) => group.id === parsed.group.id)) throw new Error(`Duplicate group id ${parsed.group.id}`);
    groups.push(parsed.group);
    for (const member of parsed.members) {
      if (ids.has(member.id)) throw new Error(`Duplicate cast id ${member.id}`);
      ids.add(member.id);
      members.push({ ...member, group_id: parsed.group.id });
    }
  }
  for (const member of members) {
    for (const tie of member.ties) {
      if (!ids.has(tie.to)) throw new Error(`${member.id} has a tie to unknown id ${tie.to}`);
    }
    if (ageOnCast(member, AS_OF_DATE) < 18) throw new Error(`${member.id} is under 18`);
    if (member.partner_eligible && member.sex !== "female") throw new Error(`${member.id}: partner_eligible is for women only`);
  }
  cached = { groups, members };
  return cached;
}

export function clearCastCache(): void {
  cached = null;
}

/** Age on a date; the birthday counts as the 15th of the birth month. */
export function ageOnCast(member: Pick<CastMember, "birth_year" | "birth_month">, date: { year: number; month: number; day: number }): number {
  const hadBirthday = date.month > member.birth_month || (date.month === member.birth_month && date.day >= 15);
  return date.year - member.birth_year - (hadBirthday ? 0 : 1);
}

function parseDate(value: string | undefined) {
  const iso = value ?? CAST_AS_OF;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error(`story_date must be YYYY-MM-DD, got ${iso}`);
  const [year, month, day] = iso.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) throw new Error(`story_date is not a real date: ${iso}`);
  return { year, month, day, iso };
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

function compact(member: CastPool["members"][number], age: number) {
  return {
    id: member.id,
    name: member.name,
    ...(member.known_as ? { known_as: member.known_as } : {}),
    sex: member.sex,
    age,
    nationality: member.nationality,
    tier: member.tier,
    headline: member.work.headline,
    ...(member.society ? { styled: member.society.styled } : {}),
    lives_now: member.lives_now,
    voice: member.voice,
    group_id: member.group_id,
  };
}

const SELECTION_WARNING =
  "One random sample of wholly fictional adults. Selection does not put anyone in the scene or make them available or interested, and play may use none of them. " +
  "Call get_cast_member for the full entry of anyone play brings in, and note their id in the run so they can come back by id alone. " +
  "Pass every cast id already used in this run in exclude_ids.";

export const CAST_COUNT_MAX = 10;

export interface SelectCastInput {
  roomTag?: CastRoom;
  city?: string;
  sex?: "female" | "male";
  tier?: CastTier;
  groupId?: string;
  partnerEligible?: boolean;
  storyDate?: string;
  ageMin?: number;
  ageMax?: number;
  count?: number;
  excludeIds?: string[];
  seed?: string;
}

export function selectCastCandidates(input: SelectCastInput) {
  const pool = loadCastPool();
  const date = parseDate(input.storyDate);
  const count = Math.min(Math.max(input.count ?? 3, 1), CAST_COUNT_MAX);
  const seed = input.seed ?? randomUUID();
  const random = seededRandom(`cast:${seed}`);
  const city = input.city ? normalize(input.city) : "";
  const excluded = new Set(input.excludeIds ?? []);
  const known = new Set(pool.members.map((member) => member.id));

  const eligible = pool.members
    .filter((member) => !excluded.has(member.id))
    .filter((member) => !input.roomTag || member.rooms.includes(input.roomTag))
    .filter((member) => !input.sex || member.sex === input.sex)
    .filter((member) => !input.tier || member.tier === input.tier)
    .filter((member) => !input.groupId || member.group_id === input.groupId)
    .filter((member) => input.partnerEligible === undefined || member.partner_eligible === input.partnerEligible)
    .filter((member) => !city || member.cities.some((candidate) => normalize(candidate) === city))
    .map((member) => ({ member, age: ageOnCast(member, date) }))
    .filter(({ age }) => age >= 18)
    .filter(({ age }) => (input.ageMin === undefined || age >= input.ageMin) && (input.ageMax === undefined || age <= input.ageMax))
    .sort((a, b) => a.member.id.localeCompare(b.member.id));

  // Spread a draw across groups: weight each group, not each person, and
  // lean away from groups already used this run, so one group does not fill
  // the run.
  const usedGroups = new Map<string, number>();
  for (const member of pool.members) {
    if (excluded.has(member.id)) usedGroups.set(member.group_id, (usedGroups.get(member.group_id) ?? 0) + 1);
  }
  const remaining = eligible.slice();
  const picked: typeof remaining = [];
  while (picked.length < count && remaining.length) {
    const byGroup = new Map<string, typeof remaining>();
    for (const candidate of remaining) {
      const list = byGroup.get(candidate.member.group_id);
      if (list) list.push(candidate);
      else byGroup.set(candidate.member.group_id, [candidate]);
    }
    const weighted = [...byGroup.entries()].map(([groupId, members]) => ({
      members,
      weight: 1 / (1 + 0.5 * (usedGroups.get(groupId) ?? 0) + picked.filter((pick) => pick.member.group_id === groupId).length),
    }));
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
  }

  const unknown = [...excluded].filter((id) => id.startsWith("cast_") && !known.has(id));
  return {
    filters: {
      room_tag: input.roomTag ?? null,
      city: input.city ?? null,
      sex: input.sex ?? null,
      tier: input.tier ?? null,
      group_id: input.groupId ?? null,
      partner_eligible: input.partnerEligible ?? null,
    },
    ages_as_of: date.iso,
    matched: eligible.length,
    returned: picked.length,
    ...(unknown.length ? { unknown_exclude_ids: unknown } : {}),
    seed,
    ...(eligible.length === 0 ? { empty_note: "Nobody unused matches. Drop a filter or try another room." } : {}),
    selection_warning: SELECTION_WARNING,
    candidates: picked.map(({ member, age }) => compact(member, age)),
  };
}

function findMember(id: string) {
  const pool = loadCastPool();
  const target = normalize(id);
  return (
    pool.members.find((member) => member.id === id) ??
    pool.members.find((member) => normalize(member.name) === target || (member.known_as && normalize(member.known_as) === target))
  );
}

export function getCastMember(id: string, storyDate?: string) {
  const pool = loadCastPool();
  const member = findMember(id);
  if (!member) throw new Error(`No cast member found for "${id}". Use an id from select_cast_candidates or get_cast_group.`);
  const date = parseDate(storyDate);
  const group = pool.groups.find((candidate) => candidate.id === member.group_id)!;
  const byId = new Map(pool.members.map((candidate) => [candidate.id, candidate]));
  return {
    notice: NOTICE,
    ages_as_of: date.iso,
    member: { ...member, age: ageOnCast(member, date) },
    group: { id: group.id, name: group.name, summary: group.summary },
    ties: member.ties.map((tie) => {
      const other = byId.get(tie.to)!;
      return { id: other.id, name: other.name, headline: other.work.headline, how: tie.how };
    }),
  };
}

export function getCastGroup(groupId: string, storyDate?: string) {
  const pool = loadCastPool();
  const target = normalize(groupId);
  const group = pool.groups.find((candidate) => candidate.id === groupId || normalize(candidate.name) === target);
  if (!group) throw new Error(`No cast group "${groupId}". list_cast_groups shows them all.`);
  const date = parseDate(storyDate);
  return {
    notice: NOTICE,
    ages_as_of: date.iso,
    group,
    members: pool.members.filter((member) => member.group_id === group.id).map((member) => compact(member, ageOnCast(member, date))),
  };
}

export function listCastGroups() {
  const pool = loadCastPool();
  return {
    notice: NOTICE,
    total_people: pool.members.length,
    groups: pool.groups.map((group) => {
      const members = pool.members.filter((member) => member.group_id === group.id);
      return {
        id: group.id,
        name: group.name,
        summary: group.summary,
        cities: group.cities,
        people: members.length,
        women: members.filter((member) => member.sex === "female").length,
        men: members.filter((member) => member.sex === "male").length,
      };
    }),
    rooms: CAST_ROOMS.map((room) => ({ room_tag: room, people: pool.members.filter((member) => member.rooms.includes(room)).length })),
  };
}
