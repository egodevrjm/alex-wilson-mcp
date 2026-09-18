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

All results are bounded. The server never writes to canonical CSVs, creates story canon, invents exact calendar dates or represents generated social reactions as genuine quotes.

## Data lifecycle

The files in `data/` are a deployment snapshot of the canonical files in the workspace `DATA/` directory. The staff and property snapshots are generated from the intranet directory source and packaged with the human-readable workbook.

To refresh the AW Holdings directory from a local stories workspace:

```sh
npm run sync-holdings -- --source /absolute/path/to/alex-wilson-opportunities-mcp/lib/intranet.ts
```

Then rebuild `data/aw_holdings_directory.xlsx` from the two generated CSVs. Before deploying any update, run:

```sh
npm run sync-data
npm run check
```

before deploying an update.

## Local development

```sh
npm install
npm run dev
```

Set `MCP_ACCESS_KEY` and connect an MCP client to `http://localhost:3000/api/mcp?key=<private-access-key>` using Streamable HTTP.
