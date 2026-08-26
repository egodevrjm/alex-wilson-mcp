import { createMcpHandler } from "mcp-handler";
import { z } from "zod";

import {
  BUNDLE_IDS,
  DATASET_IDS,
  type BundleId,
  type DatasetId,
} from "@/lib/catalog";
import {
  describeDataset,
  listDatasets,
  listDiaryPatterns,
  queryDataset,
  resolveEntity,
  resolveTargetCycle,
  selectRosterCandidates,
  selectSocialCommenters,
} from "@/lib/selectors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const datasetIdSchema = z.enum(DATASET_IDS as [DatasetId, ...DatasetId[]]);
const bundleIdSchema = z.enum(BUNDLE_IDS as [BundleId, ...BundleId[]]);

function result(value: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
  };
}

function failure(error: unknown) {
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: error instanceof Error ? error.message : "Unknown MCP tool error",
      },
    ],
  };
}

const handler = createMcpHandler(
  (server) => {
    server.tool(
      "list_datasets",
      "List the available Alex Wilson reference datasets, optionally restricted to one task bundle. Use this before querying unfamiliar data.",
      {
        bundle: bundleIdSchema.optional().describe("Optional task bundle to list."),
      },
      async ({ bundle }) => result(listDatasets(bundle)),
    );

    server.tool(
      "describe_dataset",
      "Describe one dataset, including its purpose, row count, primary key and available fields.",
      {
        dataset_id: datasetIdSchema,
      },
      async ({ dataset_id }) => result(describeDataset(dataset_id)),
    );

    server.tool(
      "query_dataset",
      "Run a bounded read-only query against one canonical CSV. Paged: when truncated is true, call again with offset set to next_offset until next_offset is null. Use format 'compact' to survey a whole dataset in one call before drilling in. Prefer the specialised roster, social and diary tools when they fit the task.",
      {
        dataset_id: datasetIdSchema,
        search: z.string().min(1).optional().describe("Case-insensitive search across the row."),
        filters: z
          .record(z.string(), z.union([z.string(), z.array(z.string())]))
          .optional()
          .describe("Field names mapped to accepted values."),
        fields: z.array(z.string()).optional().describe("Optional fields to return."),
        match: z.enum(["contains", "exact"]).default("contains"),
        limit: z.number().int().min(1).max(200).default(20),
        offset: z
          .number()
          .int()
          .min(0)
          .default(0)
          .describe("Rows to skip. Pass next_offset from the previous call to page through."),
        format: z
          .enum(["full", "compact"])
          .default("full")
          .describe(
            "compact returns one delimited line per row instead of full objects, so a whole roster fits in a single call.",
          ),
      },
      async ({ dataset_id, ...input }) => {
        try {
          return result(queryDataset({ datasetId: dataset_id, ...input }));
        } catch (error) {
          return failure(error);
        }
      },
    );

    server.tool(
      "resolve_entity",
      "Resolve a person or organisation to its permanent entity_id, roster memberships and social-account classes.",
      {
        query: z.string().min(1),
        entity_type: z
          .enum(["fictional_person", "real_public_figure", "organisation"])
          .optional(),
        limit: z.number().int().min(1).max(20).default(10),
      },
      async ({ query, entity_type, limit }) =>
        result(resolveEntity({ query, entityType: entity_type, limit })),
    );

    server.tool(
      "select_roster_candidates",
      "Draw a sample cast from Legacy, Phoenix Hollow or Summer House, spread across the whole pool rather than the top of it. This is ONE SAMPLE, not the roster: calling again with a different seed returns different people, and matched tells you how many were eligible. To see everyone, use query_dataset with format 'compact'. Results are reference candidates, not automatic attendance or canon.",
      {
        roster_id: z.enum(["legacy_100", "phoenix_hollow_100", "summer_house_125"]),
        terms: z
          .array(z.string())
          .optional()
          .describe("Scene, lane, channel, location or public-circuit terms."),
        match_mode: z.enum(["any", "all"]).default("any"),
        weights: z
          .array(z.enum(["active", "moderate", "occasional", "rare", "background"]))
          .optional(),
        kinds: z.array(z.string()).optional(),
        limit: z.number().int().min(1).max(60).default(8),
        exclude: z
          .array(z.string())
          .optional()
          .describe("entity_ids already cast in this scene. Never returned again."),
        seed: z
          .string()
          .optional()
          .describe(
            "Vary the draw between calls. The same seed and pool reproduce the same sample; a new seed gives a fresh one.",
          ),
      },
      async ({ roster_id, terms, match_mode, weights, kinds, limit, exclude, seed }) =>
        result(
          selectRosterCandidates({
            rosterId: roster_id,
            terms,
            matchMode: match_mode,
            weights,
            kinds,
            limit,
            exclude,
            seed,
          }),
        ),
    );

    server.tool(
      "select_social_commenters",
      "Select plausible people, brands and culture accounts after classifying a post. Returns candidates and constraints, never genuine comments or endorsements.",
      {
        post_tags: z.array(z.string()).min(1),
        account_classes: z
          .array(z.enum(["person", "brand", "culture_account"]))
          .optional(),
        likelihoods: z
          .array(z.enum(["Very High", "High", "Medium-High", "Medium", "Low-Medium"]))
          .optional(),
        include_handles: z
          .boolean()
          .default(false)
          .describe("Handles are unverified unless the returned account status says otherwise."),
        limit: z.number().int().min(1).max(25).optional(),
      },
      async ({ post_tags, account_classes, likelihoods, include_handles, limit }) =>
        result(
          selectSocialCommenters({
            postTags: post_tags,
            accountClasses: account_classes,
            likelihoods,
            includeHandles: include_handles,
            limit,
          }),
        ),
    );

    server.tool(
      "list_diary_patterns",
      "Find real-world events, award shows, media programmes and planning cycles relevant to a story context. Exact target dates still require official-source confirmation.",
      {
        domains: z.array(z.enum(["events", "awards", "media", "cycles"])).optional(),
        query: z.string().min(1).optional(),
        tags: z.array(z.string()).optional(),
        market: z.string().optional(),
        limit: z.number().int().min(1).max(40).default(12),
      },
      async (input) => result(listDiaryPatterns(input)),
    );

    server.tool(
      "resolve_target_cycle",
      "Prepare one diary record for a target story date. This returns its official resolution method, source and warnings; it never invents an exact date.",
      {
        domain: z.enum(["events", "awards", "media", "cycles"]),
        record_id: z.string().min(1),
        target_date: z
          .string()
          .regex(/^\d{4}(?:-\d{2}-\d{2})?$/)
          .describe("Story target year or ISO target date."),
      },
      async ({ domain, record_id, target_date }) => {
        try {
          return result(resolveTargetCycle({ domain, recordId: record_id, targetDate: target_date }));
        } catch (error) {
          return failure(error);
        }
      },
    );
  },
  {},
  {
    basePath: "/api",
    verboseLogs: false,
  },
);

export const mcpHandler = handler;
