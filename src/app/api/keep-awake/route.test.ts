import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KEEP_AWAKE_TABLE, pingDatabase } from "@/lib/keep-awake";
import { GET } from "./route";

const URL_ = "https://unit-test-project.supabase.co";
const KEY = "unit-test-service-key-0001";
const CFG = { url: URL_, key: KEY };
const ROOT = path.resolve(__dirname, "../../../..");

function fakeDatabase(answer: () => Response | Promise<Response>) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const handle = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), headers: (init?.headers ?? {}) as Record<string, string> });
    return answer();
  });
  return { calls, handle };
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", URL_);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", KEY);
  vi.stubEnv("CCS_ALLOW_SAMPLE_DATA", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("pingDatabase", () => {
  it("reads one row of one small table with the server key", async () => {
    const db = fakeDatabase(() => Response.json([{ year: 2026 }]));
    expect(await pingDatabase(CFG, db.handle as unknown as typeof fetch)).toEqual({ ok: true, rows: 1 });
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0].url).toBe(`${URL_}/rest/v1/${KEEP_AWAKE_TABLE}?select=year&limit=1`);
    expect(db.calls[0].headers.apikey).toBe(KEY);
  });

  it("counts an empty table as the database answering", async () => {
    const db = fakeDatabase(() => Response.json([]));
    expect(await pingDatabase(CFG, db.handle as unknown as typeof fetch)).toEqual({ ok: true, rows: 0 });
  });

  it("reports a paused or broken database in plain words, never the address or key", async () => {
    for (const answer of [
      () => new Response("paused", { status: 540 }),
      () => new Response("nope", { status: 404 }),
      () => Response.json({ message: "not a list" }),
      () => Promise.reject(new Error(`connect failed ${URL_} ${KEY}`)),
    ]) {
      const result = await pingDatabase(CFG, fakeDatabase(answer).handle as unknown as typeof fetch);
      expect(result.ok).toBe(false);
      expect(JSON.stringify(result)).not.toContain(KEY);
      expect(JSON.stringify(result)).not.toContain("supabase.co");
    }
  });
});

describe("GET /api/keep-awake", () => {
  it("answers ok when the database answers, every day for a month, one read each time", async () => {
    const db = fakeDatabase(() => Response.json([{ year: 2026 }]));
    vi.stubGlobal("fetch", db.handle);
    for (let day = 0; day < 31; day++) {
      const res = await GET();
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");
      const body = await res.json();
      expect(body).toMatchObject({ ok: true, database: "answered" });
      expect(Object.keys(body).sort()).toEqual(["checkedAt", "database", "ok"]);
    }
    expect(db.calls).toHaveLength(31);
  });

  it("answers 502 when the database does not, without leaking the address or key", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", fakeDatabase(() => new Response("down", { status: 503 })).handle);
    const res = await GET();
    expect(res.status).toBe(502);
    const text = await res.text();
    expect(text).toContain("503");
    expect(text).not.toContain(KEY);
    expect(text).not.toContain("supabase.co");
  });

  it("answers 500 on the live site with no database set up, and a harmless ok in a test build", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("NODE_ENV", "production");
    expect((await GET()).status).toBe(500);
    vi.stubEnv("CCS_ALLOW_SAMPLE_DATA", "1");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, database: "not connected (test build)" });
  });
});

describe("the schedule", () => {
  it("vercel.json calls /api/keep-awake once a day and keeps the nightly list refresh", () => {
    const config = JSON.parse(readFileSync(path.join(ROOT, "vercel.json"), "utf8")) as { crons: { path: string; schedule: string }[] };
    const keep = config.crons.find((c) => c.path === "/api/keep-awake");
    expect(keep).toBeDefined();
    // minute hour * * * : once a day, which the free Vercel plan allows and is well inside Supabase's one-week limit.
    expect(keep!.schedule).toMatch(/^\d{1,2} \d{1,2} \* \* \*$/);
    expect(config.crons.some((c) => c.path === "/api/email-lists/refresh-all")).toBe(true);
  });

  it("the GitHub backup runs daily, needs no secret, and calls the same address", () => {
    const yml = readFileSync(path.join(ROOT, ".github/workflows/keep-database-awake.yml"), "utf8");
    expect(yml).toMatch(/cron: "\d{1,2} \d{1,2} \* \* \*"/);
    expect(yml).toContain("/api/keep-awake");
    expect(yml).toContain("--fail");
    expect(yml).not.toMatch(/secrets\./);
  });
});
