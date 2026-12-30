import { expect, test, type Page } from "@playwright/test";
import { formatDay } from "../../src/lib/dates";
import { sampleReservations } from "../../src/lib/reservations";
import { sampleData } from "../../src/lib/sample";
import { sampleShells } from "../../src/lib/shells";
import { mockAll } from "./helpers";

/**
 * Every page says how far its own data goes, and says so when the club was shut for part of it (the dry dock, Dec 11 to 17, 2026).
 * The dates come from the data, so a refresh moves the words by itself.
 */
const NOTE = "The club was closed for dry dock from Dec 11 to Dec 17, 2026, so there is little or no activity on those days.";

/** The sample club with its data running to `day`. */
async function mockThrough(page: Page, day: string) {
  await mockAll(page);
  const data = sampleData();
  data.dataThrough = day;
  data.door.periods = data.door.periods.map((p) => (p.year === 2026 ? { ...p, lastDay: day } : p));
  await page.route("**/api/dashboard", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(data) }));
  const res = sampleReservations();
  const reservations = { ...res, through: day, cells: [...res.cells, [day, 10, 0, 1]] };
  await page.route("**/api/reservations", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(reservations) }),
  );
}

test("pages whose data covers the dry dock say the club was closed, with the right dates, visit after visit", async ({ page }) => {
  await mockThrough(page, "2026-12-30");
  for (let round = 0; round < 2; round++) {
    await page.goto("/visits");
    await expect(page.locator(".page-sub").first()).toContainText("Jan 1 – Dec 30, 2026. Door entries and reservations for");
    await expect(page.getByTestId("closure-note")).toContainText(NOTE);
    await page.goto("/timing");
    await expect(page.locator(".page-sub").first()).toContainText("Front-door entries, Jan 1 – Dec 30, 2026.");
    await expect(page.getByTestId("closure-note")).toContainText(NOTE);
    await page.goto("/reservations");
    await expect(page.locator(".page-sub").first()).toContainText("to Dec 30, 2026, by what was reserved.");
    await expect(page.getByTestId("closure-note")).toContainText(NOTE);
    await page.goto("/");
    await expect(page.getByTestId("data-dates")).toContainText("member visits Dec 30, 2026");
    await expect(page.getByTestId("data-dates")).toContainText("The last day can be a part day");
    await expect(page.getByTestId("closure-note")).toContainText(NOTE);
  }
});

test("the closure note goes away for a year it does not touch, and comes back", async ({ page }) => {
  await mockThrough(page, "2026-12-30");
  await page.goto("/timing");
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: "2025", exact: true }).click();
    await expect(page.getByTestId("closure-note")).toHaveCount(0);
    await page.getByRole("button", { name: "2026", exact: true }).click();
    await expect(page.getByTestId("closure-note")).toBeVisible();
  }
});

test("data that stops before the dry dock has no closure note", async ({ page }) => {
  await mockThrough(page, "2026-12-10");
  for (const path of ["/", "/visits", "/timing", "/reservations"]) {
    await page.goto(path);
    await expect(page.locator(".page-sub").first()).toBeVisible();
    await expect(page.locator(".stack").first()).toBeVisible();
    await expect(page.getByTestId("closure-note")).toHaveCount(0);
  }
});

test("the Summary's shell card names the last day of its own data, not 'so far'", async ({ page }) => {
  await mockThrough(page, "2026-12-30");
  await page.goto("/");
  const card = page.getByTestId("card-shells");
  await expect(card).toContainText(`outings from Jan 1 to ${formatDay(sampleShells().through, true)}, against`);
  await expect(card).toContainText("over the same dates in 2025.");
  await expect(card).not.toContainText("so far");
});

test("the front-door card says which months it compares, what an entry is, and how the unfinished month stands", async ({ page }) => {
  await mockAll(page);
  const data = sampleData();
  data.dataThrough = "2026-12-30";
  data.door.periods = data.door.periods.map((p) => (p.year === 2026 ? { ...p, lastDay: "2026-12-30" } : p));
  data.door.months = [...data.door.months.filter((m) => !(m.year === 2026 && m.month === 12)), { ...data.door.months[0], year: 2026, month: 12, allEntries: 1245 }];
  await page.route("**/api/dashboard", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(data) }));
  await page.goto("/");
  const card = page.getByTestId("card-door");
  await expect(card).toContainText("in the same months of 2025.");
  await expect(card).toContainText("Each entry is one fob tap at the front door");
  await expect(page.getByTestId("card-door-note")).toHaveText(
    "Full months only. December so far: 1,245 entries through Dec 30, with the club closed Dec 11 to Dec 17 for dry dock. It joins the comparison when the month is over.",
  );
});
