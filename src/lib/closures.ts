import { formatDay } from "./dates";

/**
 * Days the whole club was shut, so a dip in the figures reads as a closure and not as members staying away.
 * Add a line here for each new closure (Grant confirmed the first one on Dec 30, 2026: the vessel was away from its moorage
 * and no member could come aboard).
 */
export interface Closure {
  from: string;
  through: string;
  /** Reads after "closed for". */
  reason: string;
}

export const CLOSURES: readonly Closure[] = [{ from: "2026-12-11", through: "2026-12-17", reason: "dry dock" }];

/** The closures that touch these days, both ends included. */
export function closuresBetween(first: string, through: string, closures: readonly Closure[] = CLOSURES): Closure[] {
  return closures.filter((c) => c.from <= through && c.through >= first);
}

/** One plain sentence for each closure the dates touch, or "" when there is none. Days are YYYY-MM-DD, both ends included. */
export function closureNote(first: string, through: string, closures: readonly Closure[] = CLOSURES): string {
  return closuresBetween(first, through, closures)
    .map((c) => `The club was closed for ${c.reason} from ${formatDay(c.from)} to ${formatDay(c.through, true)}, so there is little or no activity on those days.`)
    .join(" ");
}
