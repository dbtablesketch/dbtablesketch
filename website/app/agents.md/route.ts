import { buildAgentsText } from "@/lib/agents/agents-text";
import { siteAddress } from "@/lib/site-address";

// Written once at export time as out/agents.md (AL-02.1).
export const dynamic = "force-static";

export function GET() {
  return new Response(buildAgentsText(siteAddress), {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
