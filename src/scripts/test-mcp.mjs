import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const endpoint = process.argv[2] ?? "http://localhost:3100/api/mcp";
const client = new Client({ name: "alex-wilson-mcp-smoke-test", version: "1.0.0" });
const transport = new StreamableHTTPClientTransport(new URL(endpoint));

await client.connect(transport);

const tools = await client.listTools();
const roster = await client.callTool({
  name: "select_roster_candidates",
  arguments: {
    roster_id: "summer_house_125",
    terms: ["Glastonbury"],
    limit: 4,
  },
});
const social = await client.callTool({
  name: "select_social_commenters",
  arguments: {
    post_tags: ["fashion_look"],
    account_classes: ["person", "brand", "culture_account"],
    limit: 6,
  },
});
const directory = await client.callTool({
  name: "route_aw_issue",
  arguments: {
    query: "press appearance and external PR",
    limit: 4,
  },
});

const rosterPayload = JSON.parse(roster.content[0].text);
const socialPayload = JSON.parse(social.content[0].text);
const directoryPayload = JSON.parse(directory.content[0].text);

if (tools.tools.length !== 13) throw new Error(`Expected 13 tools; received ${tools.tools.length}`);
if (rosterPayload.returned !== 4) throw new Error("Roster tool returned the wrong number of rows");
if (socialPayload.returned === 0) throw new Error("Social selector returned no candidates");
if (!socialPayload.candidates.some((candidate) => candidate.account_class === "brand")) {
  throw new Error("Social selector failed to preserve account-class diversity");
}
if (directoryPayload.staff[0]?.name !== "Adam Reiner") {
  throw new Error("Directory routing did not identify Adam Reiner for press and appearances");
}

console.log(
  JSON.stringify(
    {
      endpoint,
      tools: tools.tools.map((tool) => tool.name),
      roster_candidates: rosterPayload.returned,
      social_candidates: socialPayload.returned,
      directory_route: directoryPayload.staff[0]?.name,
      status: "pass",
    },
    null,
    2,
  ),
);

await client.close();
