/**
 * The daily check-in that keeps the club's free Supabase project from being paused.
 *
 * Supabase pauses a free project after about a week with too little activity. The board does not open the dashboard every
 * week, so once a day a scheduled job (vercel.json, plus a backup in .github/workflows/keep-database-awake.yml) calls
 * /api/keep-awake, which asks the database for one row of one small table. That is a real database read, so it counts as
 * activity. Like a building manager walking the vacant unit once a week so the insurer sees it is looked after.
 *
 * Nothing it reads is passed on: the answer says only whether the database answered.
 */
export const KEEP_AWAKE_TABLE = "door_periods";

export type KeepAwakeResult = { ok: true; rows: number } | { ok: false; reason: string };

export async function pingDatabase(
  cfg: { url: string; key: string },
  fetchImpl: typeof fetch = fetch,
): Promise<KeepAwakeResult> {
  try {
    const res = await fetchImpl(`${cfg.url}/rest/v1/${KEEP_AWAKE_TABLE}?select=year&limit=1`, {
      headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, reason: `The database answered ${res.status}.` };
    const body = (await res.json()) as unknown;
    if (!Array.isArray(body)) return { ok: false, reason: "The database gave an answer that was not a list of rows." };
    return { ok: true, rows: body.length };
  } catch {
    return { ok: false, reason: "The database could not be reached." };
  }
}
