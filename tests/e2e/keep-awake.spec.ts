import { expect, test } from "@playwright/test";

// The daily check-in address (src/app/api/keep-awake). This server has no database, so it gives the harmless test-build
// answer; the database read itself is covered with a stand-in database in src/app/api/keep-awake/route.test.ts.
test("the daily check-in address answers, again and again, and gives nothing away", async ({ request }) => {
  for (let i = 0; i < 10; i++) {
    const res = await request.get("/api/keep-awake");
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toContain("no-store");
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(Object.keys(body).sort()).toEqual(["checkedAt", "database", "ok"]);
  }
});
