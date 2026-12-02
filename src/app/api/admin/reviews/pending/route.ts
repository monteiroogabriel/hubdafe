import { sessionClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  const client = await sessionClient();
  const { data: administrator, error: authorizationError } = await client.rpc("is_administrator");
  if (authorizationError || administrator !== true) return new Response(null, { status: 403, headers });

  const { count, error } = await client.from("provider_revisions")
    .select("id", { count: "exact", head: true }).eq("state", "pending_review");
  if (error || count === null) return new Response(null, { status: 503, headers });

  return Response.json({ count }, { headers });
}
