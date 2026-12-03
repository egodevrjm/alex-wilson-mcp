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

All results are bounded.

## Roster draws

`select_roster_candidates` draws a fresh random sample on every call unless a `seed` is given. Lane groups come up in proportion to their size, speaking weight and term matches raise a member's odds without guaranteeing a place, and `exclude` lets a room rest its recent speakers. With `story_time` (and optionally `story_date` and `time_zone`, default Europe/London), the draw leans toward members for whom it is a waking hour at their home base, and each candidate carries a `Local Time`. Every roster member has a `Base / Region` (Phoenix Hollow) or `Core Hubs` (Summer House) entry that maps to a time zone; `tests/roster.test.ts` checks this.

## Partner pool

`data/partner_pool.json` is the versioned master file for the partner pool: 80 wholly fictional adult women, aged 20–30, that play can draw on and develop. `lib/partners.ts` checks the file against its schema when it loads.

- `select_partner_candidates` draws at random for one room tag. Each draw is weighted to keep the pool's tier mix (famous / family money / old family / modest) and nationality mix (British / European / American). The server stores no run state. Callers pass every id already used in the run as `exclude_ids`, and the draw leans away from the tiers and groups those ids have used.
- `story_date` sets the age each candidate is shown at, and checks seasonal rooms (fashion weeks, Mediterranean summer, ski, polo, festivals) against the date.
- Entries are seeds, not canon or instructions. Links to real people are acquaintance only.

To change the pool, edit the JSON and run `npm test`. `tests/partners.test.ts` checks the mix, the ages, room coverage, exclusion and the weighting. The server never writes to canonical CSVs, creates story canon, invents exact calendar dates or represents generated social reactions as genuine quotes.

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
