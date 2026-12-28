import { loadSchemaPatchContract } from "@/lib/schema-patch/load-schema-patch-contract";

// Written once at export time as out/schema-patch-contract.json (AL-03.1).
export const dynamic = "force-static";

export function GET() {
  return new Response(loadSchemaPatchContract(), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
