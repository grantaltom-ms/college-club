import { closuresBetween, type Closure } from "./closures";
import { formatDay } from "./dates";
import { fmtInt } from "./stats";

/** Plain-language pieces for the summary page, kept apart from the page so they can be tested. */

/** "+10%" or "−24%" (a true minus sign), or "no change". */
export function fmtChange(change: number): string {
  if (change === 0) return "no change";
  return `${change > 0 ? "+" : "−"}${Math.abs(change)}%`;
}

export interface StoryInput {
  /** Door entries, this year against last, percent. */
  doorChange: number | null;
  /** Club shell outings so far this year against the same dates last year, percent. */
  shellChange: number | null;
  /** Different members who took a club shell out, this year and the same dates last year. */
  rowersNow: number | null;
  rowersBefore: number | null;
}

/** The sentence a board member should read first: how building use and rowing are moving against last year. */
export function storyLines(s: StoryInput): string[] {
  const lines: string[] = [];
  if (s.doorChange !== null && s.shellChange !== null) {
    const rowers =
      s.rowersNow !== null && s.rowersBefore !== null && s.rowersBefore > s.rowersNow
        ? `, and ${s.rowersBefore - s.rowersNow} fewer members took one out`
        : "";
    if (s.doorChange > 0 && s.shellChange < 0) {
      // Only say "fewer members" when the count of rowers really fell: outings can drop while more people row.
      const fewer = s.rowersNow !== null && s.rowersBefore !== null && s.rowersNow < s.rowersBefore;
      lines.push(
        `The building is busier than last year, but ${fewer ? "fewer members are rowing club boats" : "club boats are going out less"}. Door entries are up ${s.doorChange}% while club shell outings are down ${Math.abs(s.shellChange)}%${rowers}.`,
      );
    } else {
      const dir = (n: number) => (n >= 0 ? `up ${n}%` : `down ${Math.abs(n)}%`);
      lines.push(`Door entries are ${dir(s.doorChange)} on last year and club shell outings are ${dir(s.shellChange)}${rowers}.`);
    }
  }
  return lines;
}

/**
 * Why a full-months comparison stops before the newest data: "Full months only. December so far: 1,245 entries through Dec 30,
 * with the club closed Dec 11 to Dec 17 for dry dock. It joins the comparison when the month is over." Undefined when the newest
 * month is already in the comparison.
 */
export function unfinishedMonthNote(months: { key: string; count: number; complete: boolean }[], lastDay: string, unit: string, closures?: readonly Closure[]): string | undefined {
  const open = months.find((m) => m.key === lastDay.slice(0, 7));
  if (!open || open.complete || open.count === 0) return undefined;
  const name = new Date(`${open.key}-01T12:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  const shut = closuresBetween(`${open.key}-01`, lastDay, closures)
    .map((c) => `, with the club closed ${formatDay(c.from)} to ${formatDay(c.through)} for ${c.reason}`)
    .join("");
  return `Full months only. ${name} so far: ${fmtInt(open.count)} ${unit} through ${formatDay(lastDay)}${shut}. It joins the comparison when the month is over.`;
}
