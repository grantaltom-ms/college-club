import { afterEach, describe, expect, it, vi } from "vitest";
import { isHouseholdName, loadLiveData, loadShells, toCell, toDoorMonth, toFinanceMonth, toMember, toMembershipMonth, toPeriod, toPromotedEvent, toShellData, toTotal, workPeriodOf, type ShellRow } from "./supabase";

describe("database rows to dashboard data", () => {
  it("maps a members row, turning blanks into zeros and keeping dates", () => {
    const m = toMember({
      member_name: "Test Person",
      usage_band: "4+/month",
      visits_per_month: "4.07",
      visit_days: 36,
      door_entries: 41,
      icrew_booking_days_jul_sep: null,
      last_visit: "2026-09-26",
      own_brivo_fob: true,
      joined: null,
      icrew_member_type: "Resident",
      data_through: "2026-09-27",
      visit_days_2026_01: 0,
      visit_days_2026_02: null,
      visit_days_2026_03: 1,
      visit_days_2026_04: 0,
      visit_days_2026_05: 2,
      visit_days_2026_06: 4,
      visit_days_2026_07: 20,
      visit_days_2026_08: 5,
      visit_days_2026_09: 4,
    });
    expect(m.name).toBe("Test Person");
    expect(m.visitsPerMonth).toBeCloseTo(4.07);
    expect(m.bookingDays).toBe(0);
    expect(m.bookings).toBe(0);
    expect(m.earlyShare).toBeNull();
    expect(m.weekendShare).toBeNull();
    expect(m.household).toBe(false);
    expect(m.monthly).toEqual([0, 0, 1, 0, 2, 4, 20, 5, 4, 0, 0, 0]);
    expect(m.lastVisit).toBe("2026-09-26");
  });

  it("reads October and November once the table has them", () => {
    const m = toMember({
      member_name: "Test Person", usage_band: "1-2/month", visits_per_month: 1.5, visit_days: 15, door_entries: 9,
      icrew_booking_days_jul_sep: 0, last_visit: "2026-11-10", own_brivo_fob: true, joined: null,
      icrew_member_type: "Resident", data_through: "2026-11-10",
      visit_days_2026_01: 1, visit_days_2026_02: 1, visit_days_2026_03: 1, visit_days_2026_04: 1, visit_days_2026_05: 1,
      visit_days_2026_06: 1, visit_days_2026_07: 1, visit_days_2026_08: 1, visit_days_2026_09: 1,
      visit_days_2026_10: 4, visit_days_2026_11: 2,
    });
    expect(m.monthly).toHaveLength(12);
    expect(m.monthly.slice(9)).toEqual([4, 2, 0]);
  });

  it("reads December once the table has it", () => {
    const m = toMember({
      member_name: "Test Person", usage_band: "1-2/month", visits_per_month: 1.5, visit_days: 18, door_entries: 9,
      icrew_booking_days_jul_sep: 0, last_visit: "2026-12-09", own_brivo_fob: true, joined: null,
      icrew_member_type: "Resident", data_through: "2026-12-09",
      visit_days_2026_01: 1, visit_days_2026_02: 1, visit_days_2026_03: 1, visit_days_2026_04: 1, visit_days_2026_05: 1,
      visit_days_2026_06: 1, visit_days_2026_07: 1, visit_days_2026_08: 1, visit_days_2026_09: 1,
      visit_days_2026_10: 4, visit_days_2026_11: 2, visit_days_2026_12: 3,
    });
    expect(m.monthly).toHaveLength(12);
    expect(m.monthly[11]).toBe(3);
    expect(m.monthly.reduce((a, b) => a + b, 0)).toBe(18);
  });

  it("falls back to 'No visits' for a band it does not know", () => {
    const m = toMember({ member_name: "X", usage_band: "???", visits_per_month: 0, visit_days: 0, door_entries: 0, icrew_booking_days_jul_sep: 0, last_visit: null, own_brivo_fob: false, joined: null, icrew_member_type: null, data_through: "2026-09-27", visit_days_2026_01: 0, visit_days_2026_02: 0, visit_days_2026_03: 0, visit_days_2026_04: 0, visit_days_2026_05: 0, visit_days_2026_06: 0, visit_days_2026_07: 0, visit_days_2026_08: 0, visit_days_2026_09: 0 });
    expect(m.band).toBe("0 visits");
  });

  it("maps a club totals row", () => {
    expect(toTotal({ measure: "door_by_hour", period_key: "5", all_entries: 2402, member_entries: 1918 })).toEqual({
      measure: "door_by_hour",
      key: "5",
      allEntries: 2402,
      memberEntries: 1918,
    });
  });

  it("maps the door pattern rows", () => {
    expect(toPeriod({ year: 2026, first_day: "2026-01-01", last_day: "2026-10-12" })).toEqual({
      year: 2026,
      firstDay: "2026-01-01",
      lastDay: "2026-10-12",
    });
    expect(toCell({ year: 2026, weekday: 1, hour: 5, all_entries: 435, member_entries: 404 })).toEqual({
      year: 2026,
      weekday: 1,
      hour: 5,
      allEntries: 435,
      memberEntries: 404,
    });
    expect(toDoorMonth({ year: 2025, month: 7, all_entries: 2590, member_entries: 2404, people: 325 })).toEqual({
      year: 2025,
      month: 7,
      allEntries: 2590,
      memberEntries: 2404,
      people: 325,
    });
  });
});

describe("multi-booking fields", () => {
  const base = {
    member_name: "Trevor & Tia Dyer",
    usage_band: "4+/month",
    visits_per_month: 5,
    visit_days: 40,
    door_entries: 40,
    icrew_booking_days_jul_sep: 10,
    icrew_bookings_jul_sep: 18,
    door_share_early_4to8am: "0.25",
    door_share_weekend: 0.1,
    last_visit: null,
    own_brivo_fob: true,
    joined: null,
    icrew_member_type: null,
    data_through: "2026-09-27",
    visit_days_2026_01: 0, visit_days_2026_02: 0, visit_days_2026_03: 0, visit_days_2026_04: 0, visit_days_2026_05: 0,
    visit_days_2026_06: 0, visit_days_2026_07: 0, visit_days_2026_08: 0, visit_days_2026_09: 0,
  };
  it("reads bookings, door shares and household flag", () => {
    const m = toMember(base);
    expect(m.bookings).toBe(18);
    expect(m.earlyShare).toBe(0.25);
    expect(m.weekendShare).toBe(0.1);
    expect(m.household).toBe(true);
  });
  it("reads the work-day average, and a table without the column as not loaded", () => {
    expect(toMember(base).workDaysPerWeek).toBeNull();
    expect(toMember({ ...base, work_days_per_week: null }).workDaysPerWeek).toBeNull();
    expect(toMember({ ...base, work_days_per_week: "2.38" }).workDaysPerWeek).toBe(2.38);
    expect(toMember({ ...base, work_days_per_week: 0 }).workDaysPerWeek).toBe(0);
  });
  it("takes the weeks covered from any loaded row", () => {
    expect(workPeriodOf([])).toBeNull();
    expect(workPeriodOf([{}, { work_days_from: null, work_days_through: null }])).toBeNull();
    expect(workPeriodOf([{}, { work_days_from: "2026-09-07", work_days_through: "2026-12-06" }])).toEqual({ from: "2026-09-07", through: "2026-12-06" });
  });
  it("spots shared account names only", () => {
    expect(isHouseholdName("Chris/Bridget Backschies")).toBe(true);
    expect(isHouseholdName("Eva and John Dougherty")).toBe(true);
    expect(isHouseholdName("Alexander Anderson")).toBe(false);
  });
  it("falls back to booking days when the bookings column is missing", () => {
    const { icrew_bookings_jul_sep, ...rest } = base;
    void icrew_bookings_jul_sep;
    expect(toMember(rest).bookings).toBe(10);
  });
});

describe("loading the live roster", () => {
  const cfg = { url: "https://example.supabase.co", key: "k" };
  const usageRow = (name: string) => ({
    member_name: name,
    usage_band: "4+/month",
    visits_per_month: 5,
    visit_days: 44,
    door_entries: 50,
    icrew_booking_days_jul_sep: 3,
    last_visit: "2026-09-01",
    own_brivo_fob: true,
    joined: null,
    icrew_member_type: "Int - 1",
    data_through: "2026-09-27",
    ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`visit_days_2026_0${i + 1}`, 4])),
  });
  const qbRow = (name: string, extra = {}) => ({
    qb_name: name,
    qb_member_type: "Non-Resident",
    qb_member_number: "12000",
    qb_created_on: "2021-06-14",
    link: "matched",
    usage_member_name: name,
    door_entries_if_door_only: null,
    roster_as_of: "2026-10-21",
    ...extra,
  });

  function serve(tables: Record<string, unknown[]>) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const table = new URL(url).pathname.split("/").pop() as string;
        return new Response(JSON.stringify(tables[table] ?? []), { status: 200 });
      }),
    );
  }

  afterEach(() => vi.unstubAllGlobals());

  it("builds the member list from QuickBooks, taking type and visits from the right places", async () => {
    serve({ members: [usageRow("Ann Lee"), usageRow("Only OnICrew")], qb_members: [qbRow("Ann Lee")] });
    const data = await loadLiveData(cfg);
    expect(data.members).toHaveLength(1);
    expect(data.members[0]).toMatchObject({ name: "Ann Lee", memberType: "Non-Resident", visitDays: 44, qbCreatedOn: "2021-06-14" });
    expect(data.roster).toEqual({ source: "QuickBooks member list", asOf: "2026-10-21" });
  });

  it("fails rather than quietly showing the iCrew list when the QuickBooks list is empty", async () => {
    serve({ members: [usageRow("Ann Lee")], qb_members: [] });
    await expect(loadLiveData(cfg)).rejects.toThrow(/qb_members is empty/);
  });
});

describe("finance_monthly rows", () => {
  it("maps a row, keeping blanks as zeros and the source file and note", () => {
    expect(
      toFinanceMonth({
        year: 2024,
        month: 1,
        income: 50000,
        cogs: 2000,
        gross_profit: 48000,
        expenses: 40000,
        net_operating_income: 8000,
        other_income: 100,
        other_expenses: 2000,
        net_other_income: -1900,
        net_income: 6100,
        depreciation: 3000,
        labeled_ytd_income: 50000,
        labeled_ytd_net_income: 6100,
        source_file: "Sample Board Reporting Package.xlsx",
        note: "Sample note.",
      }),
    ).toEqual({
      year: 2024,
      month: 1,
      income: 50000,
      cogs: 2000,
      grossProfit: 48000,
      expenses: 40000,
      netOperatingIncome: 8000,
      otherIncome: 100,
      otherExpenses: 2000,
      netOtherIncome: -1900,
      netIncome: 6100,
      depreciation: 3000,
      labeledYtdIncome: 50000,
      labeledYtdNetIncome: 6100,
      sourceFile: "Sample Board Reporting Package.xlsx",
      note: "Sample note.",
    });
  });
});

describe("shell ownership load", () => {
  const cfg = { url: "https://example.supabase.co", key: "k" };
  const row = (day: string, boat: string, ownership: string, rower: string): ShellRow => ({
    boat,
    seats: 1,
    day,
    kind: "member",
    minutes: 60,
    start_time: "07:00:00",
    rower_key: rower,
    ownership,
  });
  const clubTable = [
    row("2025-06-01", "Heron", "club", "rower-2025"),
    row("2026-06-01", "Heron", "club", "rower-club-2026"),
    row("2026-07-01", "OnlyInClubTable", "club", "rower-only-club"),
  ];
  const allTable = [
    row("2025-08-01", "PriorMember", "member", "rower-member-2025"),
    row("2026-06-01", "Heron", "club", "rower-club-2026"),
    row("2026-06-02", "Puffin", "member", "rower-member-2026"),
  ];

  function serve() {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        urls.push(url);
        const parsed = new URL(url);
        const table = parsed.pathname.split("/").pop() as string;
        let rows = table === "shell_outings" ? clubTable : table === "shell_outings_all" ? allTable : [];
        const day = parsed.searchParams.get("day");
        const ownership = parsed.searchParams.get("ownership");
        if (day?.startsWith("lt.")) rows = rows.filter((r) => r.day < day.slice(3));
        if (day?.startsWith("gte.")) rows = rows.filter((r) => r.day >= day.slice(4));
        if (ownership?.startsWith("eq.")) rows = rows.filter((r) => r.ownership === ownership.slice(3));
        if (ownership?.startsWith("in.")) {
          const list = ownership.slice(3).replace(/[()]/g, "").split(",");
          rows = rows.filter((r) => list.includes(r.ownership ?? ""));
        }
        return new Response(JSON.stringify(rows), { status: 200 });
      }),
    );
    return urls;
  }

  afterEach(() => vi.unstubAllGlobals());

  it("club only reads shell_outings, including 2025 and 2026, and never the full table", async () => {
    const urls = serve();
    const data = await loadShells(cfg, "2026-11-04");
    expect(urls).toEqual(["https://example.supabase.co/rest/v1/shell_outings?select=*&order=day.asc,id.asc&limit=1000&offset=0"]);
    expect(data.ownership).toEqual(["club"]);
    expect(data.memberFrom).toBeUndefined();
    expect(data.outings.map((o) => `${o.day} ${o.boat}`)).toEqual(["2025-06-01 Heron", "2026-06-01 Heron", "2026-07-01 OnlyInClubTable"]);
    expect(data.outings.every((o) => o.ownership === "club")).toBe(true);
    expect(JSON.stringify(data)).not.toMatch(/rower-/);
    expect(JSON.stringify(data)).not.toContain("PriorMember");
  });

  it("member reads every member row from shell_outings_all, including a prior year the table actually has", async () => {
    const urls = serve();
    const data = await loadShells(cfg, "2026-11-04", "member");
    expect(urls).toEqual([
      "https://example.supabase.co/rest/v1/shell_outings_all?select=*&order=day.asc,id.asc&limit=1000&offset=0&ownership=eq.member",
    ]);
    expect(data.ownership).toEqual(["member"]);
    expect(data.memberFrom).toBe("2026-01-01");
    expect(data.outings.map((o) => `${o.day} ${o.boat}`)).toEqual(["2025-08-01 PriorMember", "2026-06-02 Puffin"]);
    expect(data.outings.every((o) => o.ownership === "member")).toBe(true);
    expect(JSON.stringify(data)).not.toContain("rower-member-2026");
    expect(JSON.stringify(data)).not.toContain("Heron");
  });

  it("club plus member keeps 2025 club from the club table, adds real prior member rows, and splits 2026 by ownership", async () => {
    const urls = serve();
    const data = await loadShells(cfg, "2026-11-04", ["club", "member"]);
    expect(urls).toEqual([
      "https://example.supabase.co/rest/v1/shell_outings?select=*&order=day.asc,id.asc&limit=1000&offset=0&day=lt.2026-01-01",
      "https://example.supabase.co/rest/v1/shell_outings_all?select=*&order=day.asc,id.asc&limit=1000&offset=0&ownership=eq.member&day=lt.2026-01-01",
      "https://example.supabase.co/rest/v1/shell_outings_all?select=*&order=day.asc,id.asc&limit=1000&offset=0&ownership=in.(club,member)&day=gte.2026-01-01",
    ]);
    expect(data.outings.map((o) => `${o.day} ${o.boat} ${o.ownership}`)).toEqual([
      "2025-06-01 Heron club",
      "2025-08-01 PriorMember member",
      "2026-06-01 Heron club",
      "2026-06-02 Puffin member",
    ]);
    expect(data.ownership).toEqual(["club", "member"]);
    expect(data.memberFrom).toBe("2026-01-01");
    expect(JSON.stringify(data)).not.toContain("OnlyInClubTable");
    const stacks = (await import("./shells")).monthStacks(data.outings, "2026-11-04");
    expect(stacks.rows[5].columns.map((c) => c.segments)).toEqual([
      [1, 0],
      [1, 1],
    ]);
    expect(stacks.rows[7].columns[0].segments).toEqual([0, 1]);
    expect(stacks.rows[7].columns[1]).toEqual({ year: 2026, total: 0, segments: [0, 0] });
  });

  it("an unknown fleet falls back to the club series", async () => {
    const urls = serve();
    const data = await loadShells(cfg, "2026-11-04", "all");
    expect(urls[0]).toContain("/shell_outings?");
    expect(urls.some((url) => url.includes("shell_outings_all"))).toBe(false);
    expect(data.ownership).toEqual(["club"]);
    expect(toShellData([row("2026-03-02", "Puffin", "member", "secret")], "2026-11-04", ["member"]).outings).toEqual([
      { boat: "Puffin", seats: 1, day: "2026-03-02", team: false, minutes: 60, startHour: 7, ownership: "member" },
    ]);
  });
});

describe("membership_monthly rows", () => {
  const original = {
    year: 2026,
    month: 5,
    previous_total: 501,
    resignations: 3,
    applicants_for_approval: 5,
    transferred: null,
    with_months_approvals: 502,
    waitlist: 20,
    note: "Total transferred cell blank in source.",
  };
  const noSplit = {
    resignationsMoved: null,
    resignationsNotUsing: null,
    resignationsOther: null,
    catResident: null,
    catIntermediate: null,
    catNonResident: null,
    catSuburban: null,
    catHonorary: null,
    totalAllCategories: null,
  };

  it("maps a row, keeping blank transferred and waitlist cells as null", () => {
    expect(toMembershipMonth({ ...original, ...{ resignations_moved: null } })).toEqual({
      year: 2026,
      month: 5,
      previousTotal: 501,
      resignations: 3,
      applicants: 5,
      transferred: null,
      withApprovals: 502,
      waitlist: 20,
      ...noSplit,
      note: "Total transferred cell blank in source.",
    });
  });

  it("maps every reason and category column, and keeps the two totals apart", () => {
    expect(
      toMembershipMonth({
        ...original,
        resignations_moved: 0,
        resignations_not_using: 3,
        resignations_other: 0,
        cat_resident: 440,
        cat_intermediate: 26,
        cat_nonresident: 35,
        cat_suburban: 1,
        cat_honorary: 10,
        total_all_categories: 512,
      }),
    ).toMatchObject({
      withApprovals: 502,
      resignationsMoved: 0,
      resignationsNotUsing: 3,
      resignationsOther: 0,
      catResident: 440,
      catIntermediate: 26,
      catNonResident: 35,
      catSuburban: 1,
      catHonorary: 10,
      totalAllCategories: 512,
    });
  });

  it("keeps a real zero as 0 and a blank cell as null: a missing split is a gap, not zero", () => {
    const zero = toMembershipMonth({ ...original, resignations_moved: 0, resignations_not_using: 0, resignations_other: 0 });
    expect([zero.resignationsMoved, zero.resignationsNotUsing, zero.resignationsOther]).toEqual([0, 0, 0]);
    const blank = toMembershipMonth({ ...original, resignations_moved: null, resignations_not_using: null, resignations_other: null });
    expect([blank.resignationsMoved, blank.resignationsNotUsing, blank.resignationsOther]).toEqual([null, null, null]);
  });

  it("maps a row from a table that has not been extended yet (the new columns are not sent at all) to nulls, never to zero or undefined", () => {
    expect(toMembershipMonth(original)).toMatchObject(noSplit);
    expect(Object.values(toMembershipMonth(original)).includes(undefined as never)).toBe(false);
  });

  it("names every field it passes on, so a column added to the table later never reaches the browser", () => {
    const mapped = toMembershipMonth({ ...original, member_email: "someone@example.org", id: 9 } as never);
    expect(Object.keys(mapped).sort()).toEqual(
      [
        "year", "month", "previousTotal", "resignations", "applicants", "transferred", "withApprovals", "waitlist",
        ...Object.keys(noSplit), "note",
      ].sort(),
    );
    expect(JSON.stringify(mapped)).not.toMatch(/someone@example\.org/);
  });
});

describe("event_scoreboard rows", () => {
  const row = {
    event_name: "BINGO Night",
    event_date: "2026-09-10",
    price_label: "$20 buy-in",
    capacity: 55,
    times_promoted: 2,
    rsvp_members: 16,
    rsvp_persons: 43,
    door_entries_window: 36,
    door_comparison: "Baseline Thursdays Sep 3 and Sep 17: 27 and 24 entries in the same 4-9 PM window",
    status: "held",
    note: "Door entries agree with iCrew",
  };

  it("maps a row, naming every field", () => {
    expect(toPromotedEvent(row)).toEqual({
      name: "BINGO Night",
      date: "2026-09-10",
      priceLabel: "$20 buy-in",
      capacity: 55,
      timesPromoted: 2,
      rsvpMembers: 16,
      rsvpPersons: 43,
      doorEntriesWindow: 36,
      doorComparison: "Baseline Thursdays Sep 3 and Sep 17: 27 and 24 entries in the same 4-9 PM window",
      status: "held",
      note: "Door entries agree with iCrew",
    });
  });

  it("keeps blank cells as null, so a missing capacity or door count is never shown as 0", () => {
    const mapped = toPromotedEvent({ ...row, price_label: null, capacity: null, times_promoted: null, rsvp_members: null, rsvp_persons: null, door_entries_window: null, door_comparison: null, note: null });
    expect(mapped).toMatchObject({ priceLabel: null, capacity: null, timesPromoted: null, rsvpMembers: null, rsvpPersons: null, doorEntriesWindow: null, doorComparison: null, note: null });
  });

  it("keeps a real zero as zero", () => {
    expect(toPromotedEvent({ ...row, capacity: 0, rsvp_persons: 0, door_entries_window: 0 })).toMatchObject({ capacity: 0, rsvpPersons: 0, doorEntriesWindow: 0 });
  });

  it("reads upcoming as upcoming and anything else as held", () => {
    expect(toPromotedEvent({ ...row, status: "upcoming" }).status).toBe("upcoming");
    expect(toPromotedEvent({ ...row, status: "held" }).status).toBe("held");
    expect(toPromotedEvent({ ...row, status: "something else" }).status).toBe("held");
  });

  it("passes nothing through that it was not told about", () => {
    const mapped = toPromotedEvent({ ...row, id: 3, member_email: "someone@example.org" } as typeof row);
    expect(Object.keys(mapped).sort()).toEqual(
      ["capacity", "date", "doorComparison", "doorEntriesWindow", "name", "note", "priceLabel", "rsvpMembers", "rsvpPersons", "status", "timesPromoted"].sort(),
    );
  });
});
