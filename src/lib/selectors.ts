import { randomUUID } from "node:crypto";

import {
  DEFAULT_STORY_DATE,
  DEFAULT_STORY_ZONE,
  assertTimeZone,
  awakeFactor,
  localTime,
  placeZone,
  zonedInstant,
} from "./time-of-day";

import {
  BUNDLES,
  DATASETS,
  AW_DIRECTORY,
  DIARY_DATASETS,
  ROSTER_DATASETS,
  SOCIAL_DATASETS,
  type BundleId,
  type DatasetId,
} from "./catalog";
import {
  datasetHeaders,
  loadDataset,
  normalize,
  rowText,
  searchableText,
  splitList,
  type DataRow,
} from "./data-store";

type FilterValue = string | string[];

export interface QueryDatasetInput {
  datasetId: DatasetId;
  search?: string;
  filters?: Record<string, FilterValue>;
  fields?: string[];
  match?: "contains" | "exact";
  limit?: number;
  offset?: number;
  format?: "full" | "compact";
}

export const QUERY_LIMIT_MAX = 200;

/**
 * Column preferences for format: "compact". First match in each group wins, so
 * a roster reduces to "id | name | lane | slot | weight" and anything without
 * those columns falls back to its own first five headers.
 */
const COMPACT_PREFERENCES: string[][] = [
  ["entity_id", "staff_id", "property_id", "event_id", "award_show_id", "programme_id", "cycle_id", "trigger_id"],
  ["Name", "name", "display_name", "event_name", "award_show_name", "programme_name", "cycle_name"],
  ["role", "property_type", "Primary Lane", "anchor_or_lane", "Legacy Link / Parentage Anchor", "Kind", "kind"],
  ["team", "portfolio", "Phoenix Hollow Slot", "Default Channel Fit", "Circuit Role", "channel_or_slot"],
  [
    "Visibility Weight",
    "Speaking Weight",
    "speaking_or_visibility_weight",
    "likelihood",
    "record_status",
    "location",
  ],
];

function compactColumns(datasetId: DatasetId): string[] {
  const headers = datasetHeaders(datasetId);
  const columns: string[] = [];
  for (const group of COMPACT_PREFERENCES) {
    const hit = group.find((field) => headers.includes(field));
    if (hit && !columns.includes(hit)) columns.push(hit);
  }
  return columns.length >= 2 ? columns : headers.slice(0, 5);
}

function pick(row: DataRow, fields: string[]): DataRow {
  return Object.fromEntries(
    fields.filter((field) => field in row).map((field) => [field, row[field]]),
  );
}

function matchesFilter(
  actual: string | undefined,
  expected: FilterValue,
  match: "contains" | "exact",
): boolean {
  const actualValue = normalize(actual);
  const expectedValues = (Array.isArray(expected) ? expected : [expected]).map(normalize);
  return expectedValues.some((value) =>
    match === "exact" ? actualValue === value : actualValue.includes(value),
  );
}

export function listDatasets(bundle?: BundleId) {
  const ids = bundle ? BUNDLES[bundle] : (Object.keys(DATASETS) as DatasetId[]);
  return {
    bundle: bundle ?? null,
    datasets: ids.map((id) => ({ id, ...DATASETS[id] })),
    operating_rules: [
      "Load only the bundle needed for the current task.",
      "CSV rows are universal reference material, not automatic story canon.",
      "Use each dataset's declared primary key as its stable record identity.",
    ],
  };
}

export function describeDataset(datasetId: DatasetId) {
  return {
    id: datasetId,
    ...DATASETS[datasetId],
    fields: datasetHeaders(datasetId),
  };
}

export function queryDataset(input: QueryDatasetInput) {
  const limit = Math.min(Math.max(input.limit ?? 20, 1), QUERY_LIMIT_MAX);
  const offset = Math.max(input.offset ?? 0, 0);
  const match = input.match ?? "contains";
  const search = normalize(input.search);
  const rows = loadDataset(input.datasetId).filter((row) => {
    if (search && !searchableText(row).includes(search)) return false;
    return Object.entries(input.filters ?? {}).every(([field, value]) =>
      matchesFilter(row[field], value, match),
    );
  });

  const page = rows.slice(offset, offset + limit);
  const consumed = offset + page.length;
  const truncated = consumed < rows.length;

  const base = {
    dataset_id: input.datasetId,
    matched: rows.length,
    returned: page.length,
    offset,
    truncated,
    next_offset: truncated ? consumed : null,
  };

  if (input.format === "compact") {
    const columns = input.fields?.length ? input.fields : compactColumns(input.datasetId);
    return {
      ...base,
      columns,
      lines: page.map((row) => columns.map((field) => (row[field] ?? "").trim()).join(" | ")),
    };
  }

  return {
    ...base,
    rows: page.map((row) => (input.fields?.length ? pick(row, input.fields) : row)),
  };
}

function entityScore(row: DataRow, query: string): number {
  const id = normalize(row.entity_id);
  const name = normalize(row.display_name);
  if (id === query || name === query) return 0;
  if (id.startsWith(query) || name.startsWith(query)) return 1;
  if (id.includes(query) || name.includes(query)) return 2;
  return 3;
}

export function resolveEntity(input: {
  query: string;
  entityType?: "fictional_person" | "real_public_figure" | "organisation";
  limit?: number;
}) {
  const query = normalize(input.query);
  const limit = Math.min(Math.max(input.limit ?? 10, 1), 20);
  const registryMatches = loadDataset("entity_registry")
    .filter((row) => {
      if (input.entityType && row.entity_type !== input.entityType) return false;
      return rowText(row).includes(query);
    })
    .sort((a, b) => entityScore(a, query) - entityScore(b, query))
    .slice(0, limit);

  const memberships = loadDataset("roster_memberships");
  const socialEntries = Object.entries(SOCIAL_DATASETS) as Array<
    [keyof typeof SOCIAL_DATASETS, DatasetId]
  >;

  return {
    query: input.query,
    matched: registryMatches.length,
    entities: registryMatches.map((entity) => ({
      ...entity,
      roster_memberships: memberships
        .filter((row) => row.entity_id === entity.entity_id)
        .map((row) => ({
          roster_id: row.roster_id,
          chat_display_name: row.chat_display_name,
          lane: row.anchor_or_lane,
          weight: row.speaking_or_visibility_weight,
          use_boundary: row.use_boundary,
        })),
      social_account_classes: socialEntries
        .filter(([, datasetId]) =>
          loadDataset(datasetId).some((row) => row.entity_id === entity.entity_id),
        )
        .map(([accountClass]) => accountClass),
    })),
  };
}

const DIRECTORY_LIMIT_MAX = 100;

function directoryMeta() {
  return {
    source_workbook: AW_DIRECTORY.workbook,
    source_workbook_url: "/directory.xlsx?key=<private-access-key>",
    snapshot_as_of: AW_DIRECTORY.asOf,
    canon_warning: "Directory records describe the dated v45 opening snapshot; later played continuity supersedes it for current scenes. The 101 entries cover 100 named employees and the board chair, not the full workforce; additional established office employees are unnamed.",
  };
}

function boundedDirectoryRows(
  datasetId: "aw_staff" | "aw_properties",
  input: {
    query?: string;
    filters?: Record<string, string | undefined>;
    limit?: number;
    offset?: number;
  },
) {
  const query = normalize(input.query);
  const limit = Math.min(Math.max(input.limit ?? 20, 1), DIRECTORY_LIMIT_MAX);
  const offset = Math.max(input.offset ?? 0, 0);
  const filters = Object.entries(input.filters ?? {}).filter((entry): entry is [string, string] => Boolean(entry[1]));
  const matches = loadDataset(datasetId).filter((row) => {
    if (query && !searchableText(row).includes(query)) return false;
    return filters.every(([field, value]) => normalize(row[field]).includes(normalize(value)));
  });
  const rows = matches.slice(offset, offset + limit);
  const nextOffset = offset + rows.length;
  return {
    ...directoryMeta(),
    dataset_id: datasetId,
    matched: matches.length,
    returned: rows.length,
    offset,
    truncated: nextOffset < matches.length,
    next_offset: nextOffset < matches.length ? nextOffset : null,
    rows,
  };
}

export function listStaff(input: {
  query?: string;
  team?: string;
  location?: string;
  reportsTo?: string;
  limit?: number;
  offset?: number;
}) {
  return boundedDirectoryRows("aw_staff", {
    query: input.query,
    filters: {
      team: input.team,
      location: input.location,
      reports_to: input.reportsTo,
    },
    limit: input.limit,
    offset: input.offset,
  });
}

export function getStaffMember(identifier: string) {
  const target = normalize(identifier);
  const rows = loadDataset("aw_staff");
  const exact = rows.find(
    (row) => normalize(row.staff_id) === target || normalize(row.name) === target,
  );
  const matches = exact ? [exact] : rows.filter((row) => searchableText(row).includes(target)).slice(0, 10);
  return {
    ...directoryMeta(),
    query: identifier,
    exact: Boolean(exact),
    matched: matches.length,
    staff: matches,
  };
}

export function listProperties(input: {
  query?: string;
  portfolio?: string;
  status?: string;
  location?: string;
  limit?: number;
  offset?: number;
}) {
  return boundedDirectoryRows("aw_properties", {
    query: input.query,
    filters: {
      portfolio: input.portfolio,
      status: input.status,
      location: input.location,
    },
    limit: input.limit ?? 10,
    offset: input.offset,
  });
}

export function getProperty(identifier: string) {
  const target = normalize(identifier);
  const rows = loadDataset("aw_properties");
  const exact = rows.find(
    (row) => normalize(row.property_id) === target || normalize(row.name) === target,
  );
  const matches = exact ? [exact] : rows.filter((row) => searchableText(row).includes(target)).slice(0, 10);
  return {
    ...directoryMeta(),
    query: identifier,
    exact: Boolean(exact),
    matched: matches.length,
    properties: matches,
  };
}

const ROUTING_STOP_WORDS = new Set([
  "about", "after", "again", "alex", "from", "have", "into", "need", "please", "should", "that", "their", "there", "this", "with", "would",
]);

function routingTerms(query: string): string[] {
  return [...new Set(normalize(query).split(/[^a-z0-9]+/).filter((term) => term.length >= 3 && !ROUTING_STOP_WORDS.has(term)))];
}

function routingScore(row: DataRow, terms: string[]): number {
  const text = searchableText(row);
  return terms.reduce((score, term) => score + (text.includes(term) ? 1 : 0), 0);
}

export function routeAwIssue(input: { query: string; limit?: number }) {
  const terms = routingTerms(input.query);
  const limit = Math.min(Math.max(input.limit ?? 8, 1), 20);
  const staff = loadDataset("aw_staff")
    .map((row) => ({ row, score: routingScore(row, terms) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.row.name.localeCompare(b.row.name))
    .slice(0, limit)
    .map(({ row, score }): Record<string, string | number> => ({ match_score: score, ...row }));
  const properties = loadDataset("aw_properties")
    .map((row) => ({ row, score: routingScore(row, terms) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.row.name.localeCompare(b.row.name))
    .slice(0, Math.min(limit, 10))
    .map(({ row, score }): Record<string, string | number> => ({ match_score: score, ...row }));

  return {
    ...directoryMeta(),
    query: input.query,
    matched_terms: terms,
    routing_rule: "Matches the issue wording against recorded names, roles, teams, locations, reporting lines, remits and property management notes; it does not invent authority.",
    staff,
    properties,
  };
}

// How much more often a member of each speaking weight is drawn than a rare
// one. A weight, not a rank: sorting by rank put every active member ahead of
// every rare one, so the same dozen voices led every draw.
const WEIGHT_FACTOR: Record<string, number> = {
  active: 3,
  moderate: 2,
  occasional: 1.5,
  rare: 1,
  background: 0.5,
};

function rosterBase(row: DataRow): string {
  return row["Base / Region"] ?? row["Core Hubs"] ?? row.base_or_region ?? "";
}

function rosterWeight(row: DataRow): string {
  return row["Speaking Weight"] ?? row["Visibility Weight"] ?? "";
}

export const SELECT_LIMIT_MAX = 60;

/**
 * Field the selection is spread across, so a draw of ten comes from ten
 * corners of the room rather than ten consecutive file rows.
 */
const DIVERSIFY_FIELDS = [
  "Phoenix Hollow Slot",
  "Default Channel Fit",
  "Circuit Role",
  "Primary Lane",
  "Kind",
];

function diversifyField(row: DataRow | undefined): string {
  if (!row) return "";
  const headers = Object.keys(row);
  return DIVERSIFY_FIELDS.find((field) => headers.includes(field)) ?? headers[0] ?? "";
}

/** xmur3 seed + mulberry32. Deterministic per seed, no dependency. */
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

function compactRosterRow(row: DataRow): DataRow {
  return pick(row, [
    "entity_id",
    "Roster ID",
    "Name",
    "Chat Display Name",
    "Disambiguation Key",
    "Kind",
    "Legacy Link / Parentage Anchor",
    "Primary Lane",
    "Default Channel Fit",
    "Base / Region",
    "Phoenix Hollow Slot",
    "Circuit Role",
    "Core Hubs",
    "Public Circuit Tags",
    "Speaking Weight",
    "Visibility Weight",
    "Eligibility Rule",
    "Selection Logic",
    "Voice / Register",
    "Voice Guardrail",
    "Use Boundary",
    "Casting Notes",
    "Continuity Notes",
  ]);
}

export function selectRosterCandidates(input: {
  rosterId: keyof typeof ROSTER_DATASETS;
  terms?: string[];
  matchMode?: "any" | "all";
  weights?: string[];
  kinds?: string[];
  limit?: number;
  exclude?: string[];
  seed?: string;
  storyTime?: string;
  storyDate?: string;
  timeZone?: string;
}) {
  const datasetId = ROSTER_DATASETS[input.rosterId];
  const timeZone = input.timeZone ?? DEFAULT_STORY_ZONE;
  assertTimeZone(timeZone);
  const storyDate = input.storyDate ?? DEFAULT_STORY_DATE;
  const instant = input.storyTime ? zonedInstant(storyDate, input.storyTime, timeZone) : null;
  const terms = (input.terms ?? []).map(normalize).filter(Boolean);
  const weights = (input.weights ?? []).map(normalize);
  const kinds = (input.kinds ?? []).map(normalize);
  const matchMode = input.matchMode ?? "any";
  const limit = Math.min(Math.max(input.limit ?? 8, 1), SELECT_LIMIT_MAX);
  const exclude = new Set(input.exclude ?? []);
  // No seed means a fresh draw. Defaulting to the search terms returned the
  // same cast for the same scene every time.
  const seed = input.seed ?? randomUUID();
  const random = seededRandom(`${input.rosterId}:${seed}`);

  const matches = loadDataset(datasetId).filter((row) => {
    if (exclude.has(row.entity_id)) return false;
    const text = searchableText(row);
    const termMatch =
      terms.length === 0 ||
      (matchMode === "all"
        ? terms.every((term) => text.includes(term))
        : terms.some((term) => text.includes(term)));
    const weightMatch = weights.length === 0 || weights.includes(normalize(rosterWeight(row)));
    const kindMatch =
      kinds.length === 0 || kinds.some((kind) => normalize(row.Kind).includes(kind));
    return termMatch && weightMatch && kindMatch;
  });

  // Score, then spread. Sorting by weight alone left the pool in file order
  // inside each weight tier, so every untermed call returned the same head of
  // the CSV no matter how large the roster grew.
  const scored = matches.map((row) => ({
    row,
    hits: terms.length === 0 ? 0 : terms.filter((term) => searchableText(row).includes(term)).length,
    // Weighted random key (Efraimidis–Spirakis): higher weights tend to sort
    // first, but any member can lead.
    weight: 0,
    key: 0,
  }));

  // Matching more of the terms doubles a member's weight for each extra term.
  // A boost, not a guarantee: sorting by hits first put the same handful of
  // multi-term matches at the top of every draw.
  // With a story time, members whose home base is in the small hours are
  // drawn less: a UK morning is mostly Britain and Europe, a UK evening is
  // everyone. Members with no mappable base are left neutral.
  for (const entry of scored) {
    const factor = WEIGHT_FACTOR[normalize(rosterWeight(entry.row))] ?? 1;
    const zone = instant ? placeZone(rosterBase(entry.row)) : null;
    const awake = zone && instant ? awakeFactor(localTime(instant, zone).hour) : 1;
    entry.weight = factor * awake * Math.pow(2, Math.max(entry.hits - 1, 0));
    entry.key = Math.pow(random(), 1 / entry.weight);
  }

  const field = diversifyField(matches[0]);
  const buckets = new Map<string, typeof scored>();
  for (const entry of scored) {
    const key = (entry.row[field] ?? "").trim() || "(unassigned)";
    const bucket = buckets.get(key);
    if (bucket) bucket.push(entry);
    else buckets.set(key, [entry]);
  }
  for (const bucket of buckets.values()) {
    bucket.sort((a, b) => b.key - a.key);
  }

  // Round-robin across buckets, the same balancing shape
  // select_social_commenters already uses across account classes.
  // Buckets lead in a weighted random order, weighted by their members'
  // combined draw weight. An even shuffle gave a two-person lane as many
  // first-round places as a forty-person one, so small lanes crowded every
  // draw while members of big lanes were rarely seen.
  const bucketKey = new Map(
    [...buckets.entries()].map(([key, entries]) => {
      const mass = entries.reduce((sum, entry) => sum + entry.weight, 0);
      return [key, Math.pow(random(), 1 / mass)] as const;
    }),
  );
  const order = [...buckets.keys()].sort((a, b) => bucketKey.get(b)! - bucketKey.get(a)!);
  const selected: DataRow[] = [];
  for (let depth = 0; selected.length < limit; depth += 1) {
    let added = false;
    for (const key of order) {
      const entry = buckets.get(key)?.[depth];
      if (!entry || selected.length >= limit) continue;
      const row = compactRosterRow(entry.row);
      const zone = instant ? placeZone(rosterBase(entry.row)) : null;
      if (instant && zone) row["Local Time"] = localTime(instant, zone).label;
      selected.push(row);
      added = true;
    }
    if (!added) break;
  }

  return {
    roster_id: input.rosterId,
    dataset_id: datasetId,
    matched: matches.length,
    returned: selected.length,
    truncated: matches.length > selected.length,
    seed,
    ...(instant
      ? {
          time_of_day: {
            story_time: input.storyTime,
            time_zone: timeZone,
            story_date: storyDate,
            note:
              "Weighted toward members for whom it is a waking hour at their home base. Local Time " +
              "is each candidate's own clock; someone awake at 4am is possible, just less likely.",
          },
        }
      : {}),
    selection_warning:
      "This is a seed casting pool, and this is one sample of it. Each call without a seed " +
      "returns a different sample. Selection does not establish attendance, friendship or " +
      "story canon. To rotate the cast, pass recent speakers in exclude on the next call.",
    candidates: selected,
  };
}

const LIKELIHOOD_RANK: Record<string, number> = {
  "very high": 0,
  high: 1,
  "medium-high": 2,
  medium: 3,
  "low-medium": 4,
};

export function selectSocialCommenters(input: {
  postTags: string[];
  accountClasses?: Array<keyof typeof SOCIAL_DATASETS>;
  likelihoods?: string[];
  includeHandles?: boolean;
  limit?: number;
}) {
  const postTags = input.postTags.map(normalize).filter(Boolean);
  const matchedRules = loadDataset("social_comment_trigger_rules").filter((rule) =>
    splitList(rule.post_tags).map(normalize).some((tag) => postTags.includes(tag)),
  );

  const eligibleByRule = new Set(
    matchedRules.flatMap((rule) => splitList(rule.eligible_account_classes)),
  );
  const requestedClasses = input.accountClasses ??
    (Object.keys(SOCIAL_DATASETS) as Array<keyof typeof SOCIAL_DATASETS>);
  const eligibleClasses = requestedClasses.filter(
    (accountClass) => matchedRules.length === 0 || eligibleByRule.has(accountClass),
  );
  const likelihoods = (input.likelihoods ?? []).map(normalize);

  const candidates = eligibleClasses.flatMap((accountClass) =>
    loadDataset(SOCIAL_DATASETS[accountClass])
      .map((row) => {
        const triggers = splitList(row.trigger_tags).map(normalize);
        const avoid = splitList(row.avoid_tags).map(normalize);
        const triggerMatches = triggers.filter((tag) => postTags.includes(tag)).length;
        const blocked = avoid.some((tag) => postTags.includes(tag));
        return { row, accountClass, triggerMatches, blocked };
      })
      .filter(
        ({ row, triggerMatches, blocked }) =>
          triggerMatches > 0 &&
          !blocked &&
          (likelihoods.length === 0 || likelihoods.includes(normalize(row.likelihood))),
      ),
  );

  candidates.sort(
    (a, b) =>
      b.triggerMatches - a.triggerMatches ||
      (LIKELIHOOD_RANK[normalize(a.row.likelihood)] ?? 99) -
        (LIKELIHOOD_RANK[normalize(b.row.likelihood)] ?? 99),
  );

  const ruleCap = matchedRules.length
    ? Math.min(...matchedRules.map((rule) => Number(rule.max_named_comments) || 8))
    : 8;
  const requestedLimit = Math.min(Math.max(input.limit ?? ruleCap, 1), 25);
  const limit = Math.min(requestedLimit, ruleCap);

  const pools = eligibleClasses.map((accountClass) =>
    candidates.filter((candidate) => candidate.accountClass === accountClass),
  );
  const balancedCandidates: typeof candidates = [];
  for (let index = 0; balancedCandidates.length < limit; index += 1) {
    let added = false;
    for (const pool of pools) {
      const candidate = pool[index];
      if (!candidate || balancedCandidates.length >= limit) continue;
      balancedCandidates.push(candidate);
      added = true;
    }
    if (!added) break;
  }

  return {
    post_tags: input.postTags,
    matched_trigger_rules: matchedRules.map((rule) => ({
      trigger_id: rule.trigger_id,
      trigger_name: rule.trigger_name,
      eligible_account_classes: rule.eligible_account_classes,
      max_named_comments: rule.max_named_comments,
      reply_mix: rule.reply_mix,
      use_boundary: rule.use_boundary,
    })),
    eligible_account_classes: eligibleClasses,
    matched: candidates.length,
    returned: balancedCandidates.length,
    verification_warning:
      "Generated comments are fictionalised cameos, never genuine quotes or endorsements. Verify real accounts and target-date public context before literal use.",
    candidates: balancedCandidates.map(({ row, triggerMatches }) => {
      const base: Record<string, string | number> = {
        entity_id: row.entity_id,
        display_name: row.display_name,
        account_class: row.account_class,
        account_subtype: row.account_subtype,
        reality_layer: row.reality_layer,
        likelihood: row.likelihood,
        comment_mode: row.comment_mode,
        matched_trigger_tags: splitList(row.trigger_tags)
          .filter((tag) => postTags.includes(normalize(tag)))
          .join(";"),
        relationship_requirement: row.relationship_requirement,
        comment_style: row.comment_style,
        frequency_cap: row.frequency_cap,
        account_status: row.account_status,
        use_boundary: row.use_boundary,
        trigger_match_count: triggerMatches,
      };
      if (input.includeHandles) {
        base.legacy_handle = row.legacy_handle;
        base.instagram_handle = row.instagram_handle;
        base.x_handle = row.x_handle;
        base.tiktok_handle = row.tiktok_handle;
      }
      return base;
    }),
  };
}

export function listDiaryPatterns(input: {
  domains?: Array<keyof typeof DIARY_DATASETS>;
  query?: string;
  tags?: string[];
  market?: string;
  limit?: number;
}) {
  const domains = input.domains ?? (Object.keys(DIARY_DATASETS) as Array<keyof typeof DIARY_DATASETS>);
  const query = normalize(input.query);
  const tags = (input.tags ?? []).map(normalize).filter(Boolean);
  const market = normalize(input.market);
  const limit = Math.min(Math.max(input.limit ?? 12, 1), 40);

  const matches = domains.flatMap((domain) =>
    loadDataset(DIARY_DATASETS[domain])
      .filter((row) => {
        const text = rowText(row);
        return (
          (!query || text.includes(query)) &&
          (!market || text.includes(market)) &&
          (tags.length === 0 || tags.some((tag) => text.includes(tag)))
        );
      })
      .map((row) => ({ domain, dataset_id: DIARY_DATASETS[domain], ...row })),
  );

  return {
    domains,
    matched: matches.length,
    returned: Math.min(matches.length, limit),
    truncated: matches.length > limit,
    date_rule:
      "These are real-world patterns. Confirm the target-cycle date through date_resolution_method and official_source_url.",
    patterns: matches.slice(0, limit),
  };
}

function recordIdField(domain: keyof typeof DIARY_DATASETS): string {
  return {
    events: "event_id",
    awards: "award_show_id",
    media: "programme_id",
    cycles: "cycle_id",
  }[domain];
}

function mediaAvailabilityWarning(record: DataRow, targetDate: string): string | null {
  if (!targetDate || (!record.availability_start && !record.availability_end)) return null;
  const targetYear = Number(targetDate.slice(0, 4));
  const startYear = record.availability_start ? Number(record.availability_start.slice(0, 4)) : null;
  const endYear = record.availability_end ? Number(record.availability_end.slice(0, 4)) : null;
  if (startYear && targetYear < startYear) return "Target date predates the programme's recorded availability.";
  if (endYear && targetYear > endYear) return "Target date follows the programme's recorded availability.";
  return null;
}

export function resolveTargetCycle(input: {
  domain: keyof typeof DIARY_DATASETS;
  recordId: string;
  targetDate: string;
}) {
  const datasetId = DIARY_DATASETS[input.domain];
  const idField = recordIdField(input.domain);
  const record = loadDataset(datasetId).find((row) => row[idField] === input.recordId);
  if (!record) {
    throw new Error(`No ${input.domain} record found for ${input.recordId}`);
  }

  const warnings = [
    input.domain === "media" ? mediaAvailabilityWarning(record, input.targetDate) : null,
    record.record_status && record.record_status !== "active"
      ? `Record status is ${record.record_status}; review before use.`
      : null,
  ].filter(Boolean);

  return {
    domain: input.domain,
    target_date: input.targetDate,
    resolution_status: "requires_official_source_check",
    record,
    warnings,
    checklist: [
      "Follow the record's date_resolution_method or resolution_rule.",
      "Open official_source_url and confirm the target cycle.",
      "Keep any resolved date inside the active story version, not the universal dataset.",
      "Do not treat an editorial estimate as a published deadline.",
    ],
  };
}
