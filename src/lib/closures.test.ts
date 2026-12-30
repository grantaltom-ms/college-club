import { describe, expect, it } from "vitest";
import { CLOSURES, closureNote } from "./closures";

const NOTE = "The club was closed for dry dock from Dec 11 to Dec 17, 2026, so there is little or no activity on those days.";

describe("closureNote", () => {
  it("names the dry dock when the data covers it", () => {
    expect(closureNote("2026-01-01", "2026-12-30")).toBe(NOTE);
  });

  it("counts both ends of the closure, and says nothing for dates that miss it", () => {
    expect(closureNote("2026-01-01", "2026-12-11")).toBe(NOTE);
    expect(closureNote("2026-12-17", "2027-03-01")).toBe(NOTE);
    expect(closureNote("2026-01-01", "2026-12-10")).toBe("");
    expect(closureNote("2026-12-18", "2027-03-01")).toBe("");
    expect(closureNote("2025-01-01", "2025-12-31")).toBe("");
  });

  it("gives one sentence for each closure", () => {
    const two = [...CLOSURES, { from: "2027-02-01", through: "2027-02-02", reason: "repairs" }];
    expect(closureNote("2026-01-01", "2027-12-31", two).match(/The club was closed for/g)).toHaveLength(2);
  });

  it("lists every closure with its days in order", () => {
    for (const c of CLOSURES) expect(c.from <= c.through).toBe(true);
  });
});
