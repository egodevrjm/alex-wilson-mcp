# Alex Wilson Reference MCP

A read-only Model Context Protocol server for the Alex Wilson cross-version reference datasets.

## Endpoint

The Vercel deployment exposes Streamable HTTP at `/api/mcp?key=<private-access-key>` and a row-count health check at `/health`. `MCP_ACCESS_KEY` must be configured as a Vercel secret. The endpoint exposes no tools when the key is absent or incorrect.

## Tools

- `list_datasets`
- `describe_dataset`
- `query_dataset`
- `resolve_entity`
- `select_roster_candidates`
- `select_social_commenters`
- `list_diary_patterns`
- `resolve_target_cycle`

All results are bounded. The server never writes to canonical CSVs, creates story canon, invents exact calendar dates or represents generated social reactions as genuine quotes.

## Data lifecycle

The files in `data/` are a deployment snapshot of the canonical files in the workspace `DATA/` directory. Run:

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
