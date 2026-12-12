export type DatasetId =
  | "entity_registry"
  | "roster_memberships"
  | "legacy_roster"
  | "phoenix_hollow_roster"
  | "summer_house_roster"
  | "real_world_events"
  | "award_shows"
  | "media_programmes"
  | "diary_cycles"
  | "social_comment_people"
  | "social_comment_brands"
  | "social_comment_culture_accounts"
  | "social_comment_trigger_rules"
  | "aw_staff"
  | "aw_properties";

export type BundleId =
  | "identity"
  | "legacy_group_chat"
  | "phoenix_hollow_group_chat"
  | "summer_house_group_chat"
  | "real_world_diary"
  | "social_reactions"
  | "aw_holdings";

export interface DatasetDefinition {
  file: string;
  rows: number;
  primaryKey: string[];
  purpose: string;
}

export const DATASETS: Record<DatasetId, DatasetDefinition> = {
  entity_registry: {
    file: "entity_registry.csv",
    rows: 778,
    primaryKey: ["entity_id"],
    purpose: "Stable identity registry for every person and organisation.",
  },
  roster_memberships: {
    file: "roster_memberships.csv",
    rows: 602,
    primaryKey: ["roster_id", "entity_id"],
    purpose: "Reference-only membership overlay for the three large casting pools.",
  },
  legacy_roster: {
    file: "legacy_100_person_roster.csv",
    rows: 100,
    primaryKey: ["entity_id"],
    purpose: "Legacy 100-person group-chat seed pool.",
  },
  phoenix_hollow_roster: {
    file: "phoenix_hollow_100_person_roster.csv",
    rows: 377,
    primaryKey: ["entity_id"],
    purpose:
      "Phoenix Hollow 377-person cultural-room seed pool: founders, godfamily and parent layer, music (Rosie's own generation included), production and engineering, broadcast, classical, film, theatre, British and American comedy, fashion, New York society, Kentucky, food and hospitality, art and architecture, letters, sport, racing, dance and industry. Includes the parent of every Legacy member whose anchor names a living public figure, and a counterpart for most professions named in the Legacy parentage anchors.",
  },
  summer_house_roster: {
    file: "summer_house_125_person_roster.csv",
    rows: 125,
    primaryKey: ["entity_id"],
    purpose: "Summer House 125-person celebrity and social-circuit seed pool.",
  },
  real_world_events: {
    file: "real_world_event_patterns.csv",
    rows: 72,
    primaryKey: ["event_id"],
    purpose: "Year-agnostic real-world event patterns and date-resolution methods.",
  },
  award_shows: {
    file: "award_show_patterns.csv",
    rows: 35,
    primaryKey: ["award_show_id"],
    purpose: "Award-series timing, eligibility and target-cycle patterns.",
  },
  media_programmes: {
    file: "media_programme_patterns.csv",
    rows: 52,
    primaryKey: ["programme_id"],
    purpose: "Television, radio, podcast and digital appearance formats.",
  },
  diary_cycles: {
    file: "diary_cycle_patterns.csv",
    rows: 22,
    primaryKey: ["cycle_id"],
    purpose: "Release, chart, awards, broadcast, editorial and touring planning cycles.",
  },
  social_comment_people: {
    file: "social_comment_people.csv",
    rows: 224,
    primaryKey: ["entity_id"],
    purpose: "Celebrities, cultural figures, influencers and fictional commenters.",
  },
  social_comment_brands: {
    file: "social_comment_brands.csv",
    rows: 61,
    primaryKey: ["entity_id"],
    purpose: "Brands that may react when their public remit matches a post.",
  },
  social_comment_culture_accounts: {
    file: "social_comment_culture_accounts.csv",
    rows: 65,
    primaryKey: ["entity_id"],
    purpose: "Publishers, platforms, labels, festivals, institutions and sporting bodies.",
  },
  social_comment_trigger_rules: {
    file: "social_comment_trigger_rules.csv",
    rows: 26,
    primaryKey: ["trigger_id"],
    purpose: "Post classification, account eligibility, density and safety rules.",
  },
  aw_staff: {
    file: "aw_holdings_staff.csv",
    rows: 101,
    primaryKey: ["staff_id"],
    purpose:
      "V45 AW Holdings directory: 100 named employees plus the board chair; additional established office staff are outside this named directory; name, role, team, work location, reporting line and operating remit.",
  },
  aw_properties: {
    file: "aw_holdings_properties.csv",
    rows: 10,
    primaryKey: ["property_id"],
    purpose:
      "AW property register covering operational, AWPI rental and historical properties.",
  },
};

export const BUNDLES: Record<BundleId, DatasetId[]> = {
  identity: ["entity_registry"],
  legacy_group_chat: ["entity_registry", "roster_memberships", "legacy_roster"],
  phoenix_hollow_group_chat: [
    "entity_registry",
    "roster_memberships",
    "phoenix_hollow_roster",
  ],
  summer_house_group_chat: [
    "entity_registry",
    "roster_memberships",
    "summer_house_roster",
  ],
  real_world_diary: [
    "real_world_events",
    "award_shows",
    "media_programmes",
    "diary_cycles",
  ],
  social_reactions: [
    "social_comment_trigger_rules",
    "social_comment_people",
    "social_comment_brands",
    "social_comment_culture_accounts",
    "entity_registry",
  ],
  aw_holdings: ["aw_staff", "aw_properties"],
};

export const DATASET_IDS = Object.keys(DATASETS) as DatasetId[];
export const BUNDLE_IDS = Object.keys(BUNDLES) as BundleId[];

export const ROSTER_DATASETS = {
  legacy_100: "legacy_roster",
  phoenix_hollow_100: "phoenix_hollow_roster",
  summer_house_125: "summer_house_roster",
} as const satisfies Record<string, DatasetId>;

export const DIARY_DATASETS = {
  events: "real_world_events",
  awards: "award_shows",
  media: "media_programmes",
  cycles: "diary_cycles",
} as const satisfies Record<string, DatasetId>;

export const SOCIAL_DATASETS = {
  person: "social_comment_people",
  brand: "social_comment_brands",
  culture_account: "social_comment_culture_accounts",
} as const satisfies Record<string, DatasetId>;

export const AW_DIRECTORY = {
  staff: "aw_staff",
  properties: "aw_properties",
  workbook: "aw_holdings_directory.xlsx",
  asOf: "2025-08-11",
} as const satisfies {
  staff: DatasetId;
  properties: DatasetId;
  workbook: string;
  asOf: string;
};
