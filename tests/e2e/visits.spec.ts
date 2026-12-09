import { expect, test } from "@playwright/test";
import { sampleData } from "../../src/lib/sample";
import { headline, quietByJoined, visitsByType, workFromClub } from "../../src/lib/stats";
import { chooseFromNavMenu, mockDashboard } from "./helpers";

const sample = sampleData();
const types = visitsByType(sample.members);
const cohorts = quietByJoined(sample.members, sample.dataThrough);

test.beforeEach(async ({ page }) => mockDashboard(page));

test("the visits page shows the headline and all five usage groups", async ({ page }) => {
  await page.goto("/visits");
  await expect(page.getByRole("heading", { level: 1, name: "Member visits." })).toBeVisible();
  await expect(page.locator(".hero-number")).toHaveText("133");
  await expect(page.getByText("of 497 members visited less than once a month.")).toBeVisible();
  await expect(page.getByText(headline(sample.members).noVisitsDetail)).toBeVisible();
  await expect(page.getByText(/11 new members haven.t started yet, so they are not in the 133\./)).toBeVisible();
  await expect(page.getByTestId("roster-note")).toHaveText("Roster: QuickBooks member list, Oct 21, 2026.");
  // Five usage groups, then the members who have not started yet on their own row.
  await expect(page.locator(".band-row")).toHaveCount(6);
  await expect(page.locator('.band-row[data-band="0 visits"]')).toContainText("31");
  await expect(page.locator('.band-row[data-band="Not started yet"]')).toContainText("11 2%");
  await expect(page.getByRole("heading", { name: /^198 regulars make \d+% of all member door entries$/ })).toBeVisible();
  await expect(page.getByRole("note")).toContainText("Sample data");
});

test("shows a plain error and recovers when the data fails to load", async ({ page }) => {
  let calls = 0;
  await page.unroute("**/api/dashboard");
  const { sampleData } = await import("../../src/lib/sample");
  await page.route("**/api/dashboard", (route) => {
    calls += 1;
    if (calls === 1) return route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ error: "Could not reach the database." }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sampleData()) });
  });
  await page.goto("/visits");
  await expect(page.locator(".status-error")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".hero-number")).toHaveText("133");
});

test("the work-from-the-club card leads with the count and keeps its method one click away, across repeated visits", async ({ page }) => {
  await page.goto("/visits");
  const tile = page.getByTestId("work-from-club");
  const heading = tile.getByRole("heading", { name: /^\d+ members work from the club once a week or more$/ });
  await expect(heading).toBeVisible();
  const expected = workFromClub(sample.members);
  await expect(heading).toHaveText(`${expected.working} members work from the club once a week or more`);
  await expect(page.getByTestId("work-often-count")).toHaveText(String(expected.often));
  await expect(tile).toContainText("Weeks of Sep 7 – Dec 6, 2026.");
  const how = tile.getByText("A work day is a weekday when a member either booked a work space");
  await expect(how).toBeHidden();
  for (let i = 0; i < 4; i++) {
    await tile.getByText("How we tell").click();
    await expect(how).toBeVisible();
    await tile.getByText("How we tell").click();
    await expect(how).toBeHidden();
  }
  for (let i = 0; i < 4; i++) {
    // Each page has to be open before the menu is opened again: the menu is rebuilt, closed, when the page changes.
    await chooseFromNavMenu(page, "Usage", "Timing", /\/timing$/);
    await expect(page.getByRole("heading", { level: 1, name: "When people come." })).toBeVisible();
    await chooseFromNavMenu(page, "Usage", "Visits", /\/visits$/);
    await expect(page.getByTestId("work-often-count")).toHaveText(String(expected.often));
  }
});

test("the work-from-the-club card says so when the work-day figures are not loaded, and the Summary card agrees", async ({ page }) => {
  const data = sample;
  const bare = { ...data, workPeriod: null, members: data.members.map((m) => ({ ...m, workDaysPerWeek: null })) };
  await page.route("**/api/dashboard", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(bare) }));
  await page.goto("/visits");
  const tile = page.getByTestId("work-from-club");
  await expect(tile.getByRole("heading", { name: "Who works from the club has not been loaded yet" })).toBeVisible();
  await expect(page.getByTestId("work-often")).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByTestId("card-work")).toContainText("The work-day figures have not been loaded yet.");
});

test("the Summary's working-from-the-club card shows the same count as Visits", async ({ page }) => {
  const expected = workFromClub(sample.members);
  await page.goto("/");
  const card = page.getByTestId("card-work");
  await expect(card).toContainText(`members work from the club once a week or more (${expected.workingShareOfAll}% of members)`);
  await expect(card).toContainText(`${expected.often} of them do it twice a week or more.`);
  await expect(card).toContainText("Sep 7 – Dec 6, 2026");
});

test("the membership-type chart shows a bar for each type with its under-once-a-month share, and switches to a table and back repeatedly", async ({ page }) => {
  await page.goto("/visits");
  const card = page.getByRole("region", { name: /^Under once a month: Resident \d+%, Intermediate \d+%, Non-Resident \d+%$/ });
  await expect(card).toBeVisible();
  for (const t of types) {
    await expect(card.getByTestId(`stack-${t.type}`)).toContainText(`${t.quietShare}% under once a month`);
  }
  for (let i = 0; i < 4; i++) {
    await card.getByRole("button", { name: "View as table" }).click();
    const table = card.getByRole("table");
    await expect(table).toBeVisible();
    await expect(table.getByRole("row")).toHaveCount(types.length + 1);
    for (const t of types) await expect(table.getByRole("row", { name: new RegExp(`^${t.type}`) })).toContainText(`${t.quietShare}%`);
    await expect(card.getByTestId("stack-Resident")).toHaveCount(0);
    await card.getByRole("button", { name: "View as chart" }).click();
    await expect(card.getByTestId("stack-Resident")).toBeVisible();
  }
});

test("hovering a bar names the type and its groups", async ({ page }) => {
  await page.goto("/visits");
  const card = page.getByRole("region", { name: /^Under once a month: Resident/ });
  for (let i = 0; i < 3; i++) {
    for (const t of types) {
      await card.getByTestId(`stack-${t.type}`).locator("rect.col-hit").hover();
      await expect(card.getByRole("status")).toContainText(`${t.type}: ${t.quietShare}% under once a month`);
    }
  }
});

test("the joined-when chart shows five groups with this year marked as partial, and switches to a table and back repeatedly", async ({ page }) => {
  await page.goto("/visits");
  const card = page.getByRole("region", { name: /are the quietest/ });
  await expect(card).toBeVisible();
  await expect(card.getByRole("group", { name: /by when they joined/ })).toBeVisible();
  await expect(card.getByText("2026 so far")).toBeVisible();
  for (let i = 0; i < 4; i++) {
    await card.getByRole("button", { name: "View as table" }).click();
    const table = card.getByRole("table");
    await expect(table.getByRole("row")).toHaveCount(cohorts.length + 1);
    await expect(table.getByRole("row", { name: /^2026 so far/ })).toContainText(`${cohorts[4].quietShare}%`);
    await expect(table.getByRole("row", { name: /^Before Oct 2019/ })).toContainText(`${cohorts[0].quietShare}%`);
    await card.getByRole("button", { name: "View as chart" }).click();
    await expect(card.getByText("2026 so far")).toBeVisible();
  }
  await card.getByRole("img").last().hover();
  await expect(card.getByRole("status")).toContainText("The year is not over, so this is partial");
});

test("both new charts fit on a phone without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/visits");
  await expect(page.getByTestId("stack-Resident")).toBeVisible();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(390);
});
