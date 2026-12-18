import { pingDatabase } from "@/lib/keep-awake";
import { liveConfig } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Once a day the scheduler calls this so the free Supabase project sees activity and is not paused (see src/lib/keep-awake.ts).
 * Public on purpose: it reads one row, passes nothing on, and answers only "the database answered" or "it did not", so it
 * needs no password and the club has no secret to set. A failure answers 502 so the scheduler's log and the GitHub backup
 * job show it as failed.
 */
export async function GET() {
  const checkedAt = new Date().toISOString();
  const cfg = liveConfig();
  if (!cfg) {
    if (process.env.NODE_ENV !== "production" || process.env.CCS_ALLOW_SAMPLE_DATA === "1") {
      return Response.json({ ok: true, checkedAt, database: "not connected (test build)" }, { headers: NO_STORE });
    }
    return Response.json({ ok: false, checkedAt, error: "The database connection is not set up." }, { status: 500, headers: NO_STORE });
  }
  const result = await pingDatabase(cfg);
  if (!result.ok) {
    console.error("Daily database check-in failed:", result.reason);
    return Response.json({ ok: false, checkedAt, error: result.reason }, { status: 502, headers: NO_STORE });
  }
  return Response.json({ ok: true, checkedAt, database: "answered" }, { headers: NO_STORE });
}
