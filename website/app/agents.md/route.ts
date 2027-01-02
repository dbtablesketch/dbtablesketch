import { buildAgentsText } from "@/lib/agents/agents-text";
import { loadReferencePages } from "@/lib/reference/reference-pages";
import { siteAddress } from "@/lib/site-address";

// Written once at export time as out/agents.md (AL-02.1).
export const dynamic = "force-static";

export function GET() {
  return new Response(buildAgentsText(siteAddress, loadReferencePages()), {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
