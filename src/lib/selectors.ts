import {
  BUNDLES,
  DATASETS,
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
      "Use entity_id as the permanent identity key.",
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
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 50);
  const match = input.match ?? "contains";
  const search = normalize(input.search);
  const rows = loadDataset(input.datasetId).filter((row) => {
    if (search && !rowText(row).includes(search)) return false;
    return Object.entries(input.filters ?? {}).every(([field, value]) =>
      matchesFilter(row[field], value, match),
    );
  });

  const selected = rows.slice(0, limit).map((row) =>
    input.fields?.length ? pick(row, input.fields) : row,
  );

  return {
    dataset_id: input.datasetId,
    matched: rows.length,
    returned: selected.length,
    truncated: rows.length > selected.length,
    rows: selected,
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

const WEIGHT_RANK: Record<string, number> = {
  active: 0,
  moderate: 1,
  rare: 2,
  background: 3,
};

function rosterWeight(row: DataRow): string {
  return row["Speaking Weight"] ?? row["Visibility Weight"] ?? "";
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
}) {
  const datasetId = ROSTER_DATASETS[input.rosterId];
  const terms = (input.terms ?? []).map(normalize).filter(Boolean);
  const weights = (input.weights ?? []).map(normalize);
  const kinds = (input.kinds ?? []).map(normalize);
  const matchMode = input.matchMode ?? "any";
  const limit = Math.min(Math.max(input.limit ?? 8, 1), 25);

  const matches = loadDataset(datasetId)
    .filter((row) => {
      const text = rowText(row);
      const termMatch =
        terms.length === 0 ||
        (matchMode === "all"
          ? terms.every((term) => text.includes(term))
          : terms.some((term) => text.includes(term)));
      const weightMatch = weights.length === 0 || weights.includes(normalize(rosterWeight(row)));
      const kindMatch =
        kinds.length === 0 || kinds.some((kind) => normalize(row.Kind).includes(kind));
      return termMatch && weightMatch && kindMatch;
    })
    .sort(
      (a, b) =>
        (WEIGHT_RANK[normalize(rosterWeight(a))] ?? 99) -
        (WEIGHT_RANK[normalize(rosterWeight(b))] ?? 99),
    );

  const selected = matches.slice(0, limit).map(compactRosterRow);
  return {
    roster_id: input.rosterId,
    dataset_id: datasetId,
    matched: matches.length,
    returned: selected.length,
    truncated: matches.length > selected.length,
    selection_warning:
      "This is a seed casting pool. Selection does not establish attendance, friendship or story canon.",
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
