import { BUNDLE_IDS, DATASET_IDS } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  return Response.json(
    {
      service: "Alex Wilson Reference MCP",
      status: "ready",
      access: "read_only_private_capability_url",
      transport: "streamable_http",
      mcp_endpoint: `${origin}/api/mcp?key=<private-access-key>`,
      health_endpoint: `${origin}/health`,
      directory_workbook: `${origin}/directory.xlsx?key=<private-access-key>`,
      datasets: DATASET_IDS.length,
      bundles: BUNDLE_IDS,
      note: "Reference records are not automatic story canon.",
    },
    { headers: { "X-Robots-Tag": "noindex, nofollow" } },
  );
}
