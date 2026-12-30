import { describe, expect, it } from "vitest";
import { fmtChange, storyLines, unfinishedMonthNote } from "./summary";

describe("fmtChange", () => {
  it("signs rises and falls, with a true minus sign", () => {
    expect(fmtChange(10)).toBe("+10%");
    expect(fmtChange(-24)).toBe("−24%");
    expect(fmtChange(0)).toBe("no change");
  });
});

describe("storyLines", () => {
  const base = { doorChange: 10, shellChange: -24, rowersNow: 78, rowersBefore: 91 };

  it("calls out a busier building with less rowing", () => {
    const [first, ...rest] = storyLines(base);
    expect(first).toBe(
      "The building is busier than last year, but fewer members are rowing club boats. Door entries are up 10% while club shell outings are down 24%, and 13 fewer members took one out.",
    );
    expect(rest).toEqual([]);
  });

  it("never says fewer members rowed when the count rose, held or is unknown", () => {
    for (const rowersNow of [91, 113, null]) {
      const line = storyLines({ ...base, rowersNow })[0];
      expect(line).toContain("but club boats are going out less.");
      expect(line).not.toContain("fewer members");
    }
  });

  it("states both directions plainly when they move together", () => {
    expect(storyLines({ ...base, shellChange: 5, rowersNow: 95 })[0]).toBe("Door entries are up 10% on last year and club shell outings are up 5%.");
    expect(storyLines({ ...base, doorChange: -3, shellChange: -8 })[0]).toContain("down 3%");
  });

  it("says nothing while the shell figures are missing, and gives the same answer every time", () => {
    expect(storyLines({ ...base, shellChange: null })).toEqual([]);
    for (let i = 0; i < 5; i++) expect(storyLines(base)).toEqual(storyLines(base));
  });
});

describe("unfinishedMonthNote", () => {
  const months = [
    { key: "2026-11", count: 1696, complete: true },
    { key: "2026-12", count: 1245, complete: false },
  ];
  const dock = [{ from: "2026-12-11", through: "2026-12-17", reason: "dry dock" }];

  it("says why the newest month is left out, how far it goes and that the club was shut", () => {
    expect(unfinishedMonthNote(months, "2026-12-30", "entries", dock)).toBe(
      "Full months only. December so far: 1,245 entries through Dec 30, with the club closed Dec 11 to Dec 17 for dry dock. It joins the comparison when the month is over.",
    );
    expect(unfinishedMonthNote(months, "2026-12-09", "entries", dock)).toBe(
      "Full months only. December so far: 1,245 entries through Dec 9. It joins the comparison when the month is over.",
    );
  });

  it("says nothing once the month is finished, empty or not there", () => {
    expect(unfinishedMonthNote(months, "2026-11-30", "entries", dock)).toBeUndefined();
    expect(unfinishedMonthNote([{ ...months[1], count: 0 }], "2026-12-30", "entries", dock)).toBeUndefined();
    expect(unfinishedMonthNote([], "2026-12-30", "entries", dock)).toBeUndefined();
  });
});
