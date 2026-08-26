import { timingSafeEqual } from "node:crypto";

import { mcpHandler } from "@/lib/mcp-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function keysMatch(actual: string, expected: string): boolean {
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  return (
    actualBuffer.length === expectedBuffer.length &&
    timingSafeEqual(actualBuffer, expectedBuffer)
  );
}

async function protectedHandler(request: Request) {
  const expected = process.env.MCP_ACCESS_KEY;
  const actual = new URL(request.url).searchParams.get("key") ?? "";

  if (!expected || !keysMatch(actual, expected)) {
    return new Response("Not found", {
      status: 404,
      headers: {
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  return mcpHandler(request);
}

export {
  protectedHandler as DELETE,
  protectedHandler as GET,
  protectedHandler as POST,
};
