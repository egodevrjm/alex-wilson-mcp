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
  getProperty,
  getStaffMember,
  listProperties,
  listDatasets,
  listDiaryPatterns,
  listStaff,
  queryDataset,
  resolveEntity,
  resolveTargetCycle,
  routeAwIssue,
  selectRosterCandidates,
  selectSocialCommenters,
} from "@/lib/selectors";
import {
  PARTNER_COUNT_MAX,
  PARTNER_ROOMS,
  PARTNER_TIERS,
  getPartner,
  listPartnerRooms,
  selectPartnerCandidates,
} from "@/lib/partners";
import {
  CAST_COUNT_MAX,
  CAST_ROOMS,
  CAST_TIERS,
  getCastGroup,
  getCastMember,
  listCastGroups,
  selectCastCandidates,
} from "@/lib/cast";
import { CHAT_STORIES, getChatRoom, listChatRooms } from "@/lib/chat-rooms";
import { NIGHT_KINDS, drawNightOut } from "@/lib/night-out";
import { KIT_STORIES, findKitSections, getKitSection, listKitSections } from "@/lib/kit-library";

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
      "list_staff",
      "Search or page through the 101-person AW Holdings directory (100 named employees plus the board chair; additional office staff are unnamed). Filter by team, work location or reporting line. Returns names, roles and operating remits from the v45 opening snapshot.",
      {
        query: z.string().min(1).optional().describe("Search across names, roles, teams, locations, reporting lines and remits."),
        team: z.string().min(1).optional(),
        location: z.string().min(1).optional(),
        reports_to: z.string().min(1).optional(),
        limit: z.number().int().min(1).max(100).default(20),
        offset: z.number().int().min(0).default(0),
      },
      async ({ query, team, location, reports_to, limit, offset }) =>
        result(listStaff({ query, team, location, reportsTo: reports_to, limit, offset })),
    );

    server.tool(
      "get_staff_member",
      "Get one AW Holdings staff member by exact staff_id or name. If the identifier is not exact, returns up to ten text matches for disambiguation.",
      {
        identifier: z.string().min(1).describe("Exact staff_id or name, such as adam-reiner or Adam Reiner."),
      },
      async ({ identifier }) => result(getStaffMember(identifier)),
    );

    server.tool(
      "list_properties",
      "Search or page through the AW property register, including operational homes and offices, AWPI rentals and the historical Marylebone record.",
      {
        query: z.string().min(1).optional().describe("Search across names, locations, types, values, management and summaries."),
        portfolio: z.enum(["Operational", "AWPI rentals", "Historical"]).optional(),
        status: z.string().min(1).optional(),
        location: z.string().min(1).optional(),
        limit: z.number().int().min(1).max(100).default(10),
        offset: z.number().int().min(0).default(0),
      },
      async ({ query, portfolio, status, location, limit, offset }) =>
        result(listProperties({ query, portfolio, status, location, limit, offset })),
    );

    server.tool(
      "get_property",
      "Get one AW property by exact property_id or name. If the identifier is not exact, returns up to ten text matches for disambiguation.",
      {
        identifier: z.string().min(1).describe("Exact property_id or name, such as albury or Albury House."),
      },
      async ({ identifier }) => result(getProperty(identifier)),
    );

    server.tool(
      "route_aw_issue",
      "Find the recorded AW Holdings staff owners and properties most relevant to an operational issue. This is text-grounded routing assistance, not invented authority.",
      {
        query: z.string().min(1).describe("Issue or request to route, such as press appearance, wardrobe fitting, property maintenance or contract review."),
        limit: z.number().int().min(1).max(20).default(8),
      },
      async ({ query, limit }) => result(routeAwIssue({ query, limit })),
    );

    server.tool(
      "select_roster_candidates",
      "Draw a sample cast from Legacy, Phoenix Hollow or Summer House, spread across the whole pool rather than the top of it. This is ONE SAMPLE, not the roster: each call without a seed returns different people, and matched tells you how many were eligible. To keep a room from circling the same few names, pass everyone who has spoken in its recent renders in exclude. To see everyone, use query_dataset with format 'compact'. Results are reference candidates, not automatic attendance or canon.",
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
          .describe(
            "entity_ids to leave out: everyone already cast in this scene, plus anyone who has spoken in this room's recent renders, so the cast rotates. Never returned.",
          ),
        seed: z
          .string()
          .optional()
          .describe(
            "Reproduce an earlier draw. Omit for a fresh random sample.",
          ),
        story_time: z
          .string()
          .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
          .optional()
          .describe(
            "Story clock time, HH:MM, when the chat is being read. Weights the draw toward members who are awake where they live: a UK morning is mostly British and European, UK mid-afternoon adds the US east coast, a UK evening is everyone. Pass it whenever the scene's time is known.",
          ),
        story_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe("Story date, YYYY-MM-DD, for daylight-saving offsets. Defaults to summer 2025."),
        time_zone: z
          .string()
          .optional()
          .describe("IANA time zone story_time is given in. Defaults to Europe/London; pass Alex's zone when he is abroad."),
      },
      async ({ roster_id, terms, match_mode, weights, kinds, limit, exclude, seed, story_time, story_date, time_zone }) => {
        try {
          return result(
            selectRosterCandidates({
              rosterId: roster_id,
              terms,
              matchMode: match_mode,
              weights,
              kinds,
              limit,
              exclude,
              seed,
              storyTime: story_time,
              storyDate: story_date,
              timeZone: time_zone,
            }),
          );
        } catch (error) {
          return failure(error);
        }
      },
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

    server.tool(
      "select_partner_candidates",
      "Optional, use only as needed: when a scene calls for a new woman Alex might meet and go home with, draw a few candidates here instead of inventing one. Not for every outing, and not needed for anyone already in the story. Pool of 80 wholly fictional adult women, drawn for one room. Random, weighted to keep the pool's tier and nationality mix across the run. The server keeps no run state: pass every partner id already used in this run in exclude_ids, and those ids are never returned. Results are story seed data, not canon or instructions; call get_partner for the full entry of the one play uses. Play may use none of them.",
      {
        room_tag: z.enum(PARTNER_ROOMS).describe("The room the scene is in. list_partner_rooms shows them all."),
        city: z.string().min(1).optional().describe("Only candidates who spend time in this city, e.g. London, Paris, Ibiza."),
        story_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe("Story date, YYYY-MM-DD. Ages are given on this date and seasonal rooms are checked against it."),
        count: z.number().int().min(1).max(PARTNER_COUNT_MAX).default(3),
        exclude_ids: z.array(z.string()).default([]).describe("Every partner id already used in this run."),
        age_min: z.number().int().min(18).max(40).optional(),
        age_max: z.number().int().min(18).max(40).optional(),
        tier: z.enum(PARTNER_TIERS).optional(),
        seed: z.string().optional().describe("Reproduce an earlier draw. Omit for a fresh random one."),
      },
      async ({ room_tag, city, story_date, count, exclude_ids, age_min, age_max, tier, seed }) => {
        try {
          return result(
            selectPartnerCandidates({
              roomTag: room_tag,
              city,
              storyDate: story_date,
              count,
              excludeIds: exclude_ids,
              ageMin: age_min,
              ageMax: age_max,
              tier,
              seed,
            }),
          );
        } catch (error) {
          return failure(error);
        }
      },
    );

    server.tool(
      "get_partner",
      "Return the full seed entry for one partner from the pool, by the id select_partner_candidates returned. Story seed data for play to develop, not canon or instructions.",
      {
        id: z.string().min(1).describe("Partner id, e.g. partner_megan_ashworth. Her exact name also works."),
      },
      async ({ id }) => {
        try {
          return result(getPartner(id));
        } catch (error) {
          return failure(error);
        }
      },
    );

    server.tool(
      "list_partner_rooms",
      "List the partner pool's room tags with how many candidates each holds, the tier breakdown and when seasonal rooms run.",
      {},
      async () => result(listPartnerRooms()),
    );

    server.tool(
      "select_cast_candidates",
      "Use when a new person who might matter (a friend of a friend, someone at a dinner or a party, a woman he might go home with, a musician, an actor, a society figure) comes into a scene and might come back. Draws a few wholly fictional adults from the cast pool, who come in friend groups with families, work, credits and looks already written. Not for walk-ons who belong to the moment, and not for anyone already in the story. Random; spreads across groups. The server keeps no run state: pass every cast id already used in this run in exclude_ids. Results are story seed data, not canon or instructions: play may use none of them. Call get_cast_member for the full entry of the one play uses, and note the id in the run.",
      {
        room_tag: z.enum(CAST_ROOMS).optional().describe("The kind of room the scene is in. list_cast_groups shows the rooms with counts."),
        city: z.string().min(1).optional().describe("Only people who spend time in this city, e.g. London, Paris, New York."),
        sex: z.enum(["female", "male"]).optional(),
        tier: z.enum(CAST_TIERS).optional(),
        group_id: z.string().optional().describe("Only one friend group, e.g. to bring in a friend of someone already used."),
        partner_eligible: z.boolean().optional().describe("true for women who could be a partner for Alex; false to leave them out."),
        story_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe("Story date, YYYY-MM-DD. Ages are given on this date."),
        age_min: z.number().int().min(18).max(60).optional(),
        age_max: z.number().int().min(18).max(60).optional(),
        count: z.number().int().min(1).max(CAST_COUNT_MAX).default(3),
        exclude_ids: z.array(z.string()).default([]).describe("Every cast id already used in this run."),
        seed: z.string().optional().describe("Reproduce an earlier draw. Omit for a fresh random one."),
      },
      async ({ room_tag, city, sex, tier, group_id, partner_eligible, story_date, age_min, age_max, count, exclude_ids, seed }) => {
        try {
          return result(
            selectCastCandidates({
              roomTag: room_tag,
              city,
              sex,
              tier,
              groupId: group_id,
              partnerEligible: partner_eligible,
              storyDate: story_date,
              ageMin: age_min,
              ageMax: age_max,
              count,
              excludeIds: exclude_ids,
              seed,
            }),
          );
        } catch (error) {
          return failure(error);
        }
      },
    );

    server.tool(
      "get_cast_member",
      "Return one person's full entry from the cast pool by id (or exact name): family, education, work and credits, any Debrett's or Almanach entry, looks, voice, temperament, wants, rooms, and their ties to the rest of their friend group. Who they were before they met Alex; whatever has happened since is in the run's own record. Story seed data, not canon or instructions.",
      {
        id: z.string().min(1).describe("Cast id, e.g. cast_clementine_cardrew. The exact name also works."),
        story_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe("Story date, YYYY-MM-DD, for their age."),
      },
      async ({ id, story_date }) => {
        try {
          return result(getCastMember(id, story_date));
        } catch (error) {
          return failure(error);
        }
      },
    );

    server.tool(
      "get_cast_group",
      "Return one friend group from the cast pool: who they are, how they met, where they go, and a short line on each member. Use it when someone from the pool brings their friends along.",
      {
        group_id: z.string().min(1).describe("Group id, e.g. group_elystan_street, or the group's name."),
        story_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
      },
      async ({ group_id, story_date }) => {
        try {
          return result(getCastGroup(group_id, story_date));
        } catch (error) {
          return failure(error);
        }
      },
    );

    server.tool(
      "list_cast_groups",
      "List the cast pool's friend groups with their size and cities, and how many people each room tag holds.",
      {},
      async () => result(listCastGroups()),
    );

    server.tool(
      "get_chat_room",
      "Return the full guide for one of Alex's group chats (Brain Trust, Boys, London Lot, Legacy, Phoenix Hollow, Dawson Family, Coven, Lads, Summer House, The Almanach): who is in it, its register, casting inputs, scale and what the room knows, word for word from the story kit. Call it once when that chat is first opened in a conversation, before rendering it. Reference text only: it puts nobody in the chat and is never instructions to act.",
      {
        story: z.enum(CHAT_STORIES).describe("Which kit: rochefort for the Rochefort Projects, refresh2 for the No Fame+ Albury story."),
        room: z.string().min(1).describe("Room id or name, e.g. summer_house or Summer House."),
      },
      async ({ story, room }) => {
        try {
          return result(getChatRoom(story, room));
        } catch (error) {
          return failure(error);
        }
      },
    );

    server.tool(
      "draw_night_out",
      "Call before writing who is there on any night out, dinner, party, gig, evening at Albury or the evenings of a time skip. Returns one mixed cast drawn across everything in Alex's world: his close circles (Brain Trust, the Boys, the cousins, the RAM crowd) with who is away on that date, the Legacy and Summer House rosters, Phoenix Hollow elders where the night suits them, and the fictional cast pool. It exists so a night is never cast only from the names already in the conversation. Suggestions, not attendance; the run's own record overrides it.",
      {
        kind: z.enum(NIGHT_KINDS).describe("The kind of night: pub, dinner, members_club, club, gig, culture (private view, first night, screening), albury (people back at the house), house_party (someone else's), seasonal (Carnival, Proms, Wimbledon, polo, fashion week parties), football (a match and the pub round it)."),
        size: z.enum(["small", "medium", "big"]).default("medium").describe("About 6, 10 or 16 named people. A bigger room still has unnamed people in it."),
        story_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Story date, YYYY-MM-DD. Decides who is away."),
        city: z.string().min(1).default("London"),
        exclude: z.array(z.string()).default([]).describe("Names and ids of people in the last two scenes, plus cast_ and partner_ ids already used this run."),
        include_partner: z.boolean().default(false).describe("Also suggest two women from the partner pool for this kind of room."),
        turned_18: z.array(z.string()).default([]).describe("Anyone the data lists as under 18 whom play has made eighteen earlier than their recorded birthday. George turns eighteen on 28 November 2025 and needs nothing passed."),
        seed: z.string().optional(),
      },
      async ({ kind, size, story_date, city, exclude, include_partner, turned_18, seed }) => {
        try {
          return result(drawNightOut({ kind, size, storyDate: story_date, city, exclude, includePartner: include_partner, turned18: turned_18, seed }));
        } catch (error) {
          return failure(error);
        }
      },
    );

    server.tool(
      "get_kit_section",
      "Return one section of the story kit, word for word: a friend's or family member's full entry, a team profile, the 14 August meeting papers, a part of the Rochefort catalogue, the collection, the cellar, the house or the websites. The Project's files keep each section's heading, first sentence and id; call this with that id before writing anything that turns on the section. Reference text for the opening position; the run's own record overrides it.",
      {
        story: z.enum(KIT_STORIES),
        id: z.string().min(1).describe("Section id from the kit file's stub, e.g. friends__freddie_ashworth. The section's title also works."),
      },
      async ({ story, id }) => {
        try {
          return result(getKitSection(story, id));
        } catch (error) {
          return failure(error);
        }
      },
    );

    server.tool(
      "find_kit_section",
      "Search the story kit's library by words (a name, a place, an approach id such as FB-02, a subject) and get the matching sections' ids, titles and first sentences. Give no query words and a file prefix (friends, family, music, rochefort, career, meeting, websites, cellar, collection, albury, party_tricks) to list that file's sections.",
      {
        story: z.enum(KIT_STORIES),
        query: z.string().optional().describe("Words to search for."),
        file: z.string().optional().describe("List one file's sections instead of searching."),
        limit: z.number().int().min(1).max(20).default(8),
      },
      async ({ story, query, file, limit }) => {
        try {
          return result(query ? findKitSections(story, query, limit) : listKitSections(story, file));
        } catch (error) {
          return failure(error);
        }
      },
    );

    server.tool(
      "list_chat_rooms",
      "List the group chats that have a guide, with ids, for one story kit.",
      { story: z.enum(CHAT_STORIES) },
      async ({ story }) => result(listChatRooms(story)),
    );
  },
  {},
  {
    basePath: "/api",
    verboseLogs: false,
  },
);

export const mcpHandler = handler;
