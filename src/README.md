# Alex Wilson Reference MCP

A read-only Model Context Protocol server for the Alex Wilson cross-version reference datasets.

## Endpoint

The Vercel deployment exposes Streamable HTTP at `/api/mcp?key=<private-access-key>` and a row-count health check at `/health`. `MCP_ACCESS_KEY` must be configured as a Vercel secret. The endpoint exposes no tools when the key is absent or incorrect.

The AW Holdings directory workbook is available to authorised users at `/directory.xlsx?key=<private-access-key>`. It uses the same key and returns `404` when the key is absent or incorrect.

## Tools

- `list_datasets`
- `describe_dataset`
- `query_dataset`
- `resolve_entity`
- `list_staff`
- `get_staff_member`
- `list_properties`
- `get_property`
- `route_aw_issue`
- `select_roster_candidates`
- `select_social_commenters`
- `list_diary_patterns`
- `resolve_target_cycle`
- `select_partner_candidates`
- `get_partner`
- `list_partner_rooms`
- `select_cast_candidates`
- `get_cast_member`
- `get_cast_group`
- `list_cast_groups`
- `draw_night_out`
- `get_kit_section`
- `find_kit_section`
- `get_chat_room`
- `list_chat_rooms`

All results are bounded.

## Roster draws

`select_roster_candidates` draws a fresh random sample on every call unless a `seed` is given. Lane groups come up in proportion to their size, speaking weight and term matches raise a member's odds without guaranteeing a place, and `exclude` lets a room rest its recent speakers. With `story_time` (and optionally `story_date` and `time_zone`, default Europe/London), the draw leans toward members for whom it is a waking hour at their home base, and each candidate carries a `Local Time`. Every roster member has a `Base / Region` (Phoenix Hollow) or `Core Hubs` (Summer House) entry that maps to a time zone; `tests/roster.test.ts` checks this.

## Partner pool

`data/partner_pool.json` is the versioned master file for the partner pool: 80 wholly fictional adult women, aged 20–30, that play can draw on and develop. `lib/partners.ts` checks the file against its schema when it loads.

- `select_partner_candidates` draws at random for one room tag. Each draw is weighted to keep the pool's tier mix (famous / family money / old family / modest) and nationality mix (British / European / American). The server stores no run state. Callers pass every id already used in the run as `exclude_ids`, and the draw leans away from the tiers and groups those ids have used.
- `story_date` sets the age each candidate is shown at, and checks seasonal rooms (fashion weeks, Mediterranean summer, ski, polo, festivals) against the date.
- Entries are seeds, not canon or instructions. Links to real people are acquaintance only.

To change the pool, edit the JSON and run `npm test`. `tests/partners.test.ts` checks the mix, the ages, room coverage, exclusion and the weighting. The server never writes to canonical CSVs, creates story canon, invents exact calendar dates or represents generated social reactions as genuine quotes.

## Cast pool

`data/cast/` holds the cast pool: wholly fictional adults in friend groups, one JSON file per group, so a person play brings in arrives with a world already written and can come back in a later session by id alone. `lib/cast.ts` checks every file against its schema when it loads: ids are unique, every tie points at a real member, everyone is an adult on 1 August 2025 and only women are `partner_eligible`.

- Each entry holds who the person was before meeting Alex: family, education, work and credits (fictional works, even on real channels, labels or stages), a Debrett's or Almanach-style entry for titled families, looks, voice, temperament, wants, rooms, cities and ties to the rest of the group. Nothing in an entry gives them history with Alex; that is play's and lives in the run's record.
- `select_cast_candidates` draws by room, city, sex, tier, group or partner eligibility, spreads across groups, and leans away from groups the run has already used. The server stores no run state: callers pass every cast id already used as `exclude_ids`.
- Invented peerages, baronetcies and continental houses are checked against real ones by hand before they go in. `tests/cast.test.ts` checks the schema, ages, ties, room coverage, surname clashes with the partner pool and the roster datasets, and the draw.

To add a group, add a file to `data/cast/` and run `npm test`.

## Night-out draw

`draw_night_out` returns one mixed cast for a social scene: Alex's close circles from `data/close_circle.json` (with who is away on the story date), the Legacy and Summer House rosters, Phoenix Hollow elders where the night suits them, and the fictional cast pool. The mix per kind of night is the `MIX` table in `lib/night-out.ts`. `close_circle.json` is the opening position from the kits' `CORE_TRAITS.md` and `WHERE_EVERYONE_IS.md`; update it when those change.

## Kit library

`data/kit_library/<story>/` holds sections of a story kit's own files, moved out of the claude.ai Project word for word so they are fetched only when needed. `data/kit_library/<story>.manifest.json` lists which headings move; `python3 scripts/build_kit_library.py <story> <upload dir> <manifest> [<stub dir>]` rebuilds the library and, with a stub dir, writes the kit files with each moved section replaced by its heading, first sentence and id. `get_kit_section` returns a section; `find_kit_section` searches or lists them. Edit the full text in the baseline kit (ROCHEFORT_2) and rebuild; never edit the generated files by hand.

## Chat-room guides

`data/chat_rooms/<story>/` holds one guide per group chat, copied word for word from that kit's `09_CHATS.md` by `python3 scripts/build_chat_rooms.py <story> <path to 09_CHATS.md>` (stories: `rochefort`, `refresh2`). `get_chat_room` returns a room's whole guide so it need not live in the Project. Edit the kit file and rebuild; never edit the generated guides by hand.

## Data lifecycle

The files in `data/` are the master copy of every reference dataset. The old workspace `DATA/` folder was retired on 3 December 2026, so edit the CSVs here directly. When a CSV gains or loses rows, update its `rows` count in `lib/catalog.ts`; `/health` reports any mismatch. The staff and property snapshots are generated from the intranet directory source and packaged with the human-readable workbook.

To refresh the AW Holdings directory from a local stories workspace:

```sh
npm run sync-holdings -- --source /absolute/path/to/alex-wilson-opportunities-mcp/lib/intranet.ts
```

Then rebuild `data/aw_holdings_directory.xlsx` from the two generated CSVs. Before deploying any update, run:

```sh
npm run check
```

## Local development

```sh
npm install
npm run dev
```

Set `MCP_ACCESS_KEY` and connect an MCP client to `http://localhost:3000/api/mcp?key=<private-access-key>` using Streamable HTTP.
