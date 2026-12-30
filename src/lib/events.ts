import { formatDay } from "./dates";
import type { EventsData, PromotedEvent } from "./types";

/** Events in date order, oldest first. Two on one day keep a steady order by name. */
export function sortEvents(events: PromotedEvent[]): PromotedEvent[] {
  return [...events].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

/** True for an event that has not happened yet, whose registrations are still "so far". */
export function isUpcoming(event: PromotedEvent): boolean {
  return event.status === "upcoming";
}

/**
 * How full the event is: persons (members plus guests) as a whole percentage of the capacity.
 * Null when there is no capacity (a percentage of nothing is not shown) or no persons count.
 * It can pass 100 when an event took more people than its capacity; that is shown as it is.
 */
export function capacityFilledPct(event: PromotedEvent): number | null {
  if (event.capacity === null || event.capacity <= 0 || event.rsvpPersons === null) return null;
  return Math.round((event.rsvpPersons / event.capacity) * 100);
}

/**
 * How full the paid events that have been held were, lowest to highest, for the Board targets row: "53–100% across 6 paid events
 * held, Sep 10 to Dec 4, 2026". Worked out from the scoreboard so it moves when an event is added. Free events and events with no
 * capacity are left out. Null when there is nothing to describe.
 */
export function paidCapacityWords(events: PromotedEvent[]): string | null {
  const held = sortEvents(events).filter(
    (e) => !isUpcoming(e) && e.priceLabel !== null && e.priceLabel.trim().toLowerCase() !== "free" && capacityFilledPct(e) !== null,
  );
  if (held.length === 0) return null;
  const pcts = held.map((e) => capacityFilledPct(e) as number);
  const [low, high] = [Math.min(...pcts), Math.max(...pcts)];
  const first = held[0].date;
  const last = held[held.length - 1].date;
  const when = first === last ? formatDay(last, true) : `${formatDay(first, first.slice(0, 4) !== last.slice(0, 4))} to ${formatDay(last, true)}`;
  return `${low === high ? low : `${low}–${high}`}% across ${held.length} paid ${held.length === 1 ? "event" : "events"} held, ${when}`;
}

/**
 * Made-up events for development and tests, clearly labelled sample.
 * These are invented figures, not the real club's: the real pilot rows are loaded from db/event_scoreboard.csv.
 * The three cover a paid event with a door comparison, a free event with no capacity set, and one still upcoming.
 */
export function sampleEvents(): EventsData {
  return {
    source: "sample",
    events: [
      {
        name: "Sample Trivia Night",
        date: "2024-03-07",
        priceLabel: "$10",
        capacity: 40,
        timesPromoted: 2,
        rsvpMembers: 12,
        rsvpPersons: 30,
        doorEntriesWindow: 28,
        doorComparison: "Sample baseline: two ordinary Thursdays had 20 and 22 entries in the same window",
        status: "held",
        note: "Sample note: invented numbers for testing",
      },
      {
        name: "Sample Open House",
        date: "2024-03-16",
        priceLabel: "Free",
        capacity: null,
        timesPromoted: 1,
        rsvpMembers: 9,
        rsvpPersons: 14,
        doorEntriesWindow: null,
        doorComparison: null,
        status: "held",
        note: null,
      },
      {
        name: "Sample Winter Tasting",
        date: "2024-03-28",
        priceLabel: "$15",
        capacity: 30,
        timesPromoted: 3,
        rsvpMembers: 11,
        rsvpPersons: 21,
        doorEntriesWindow: null,
        doorComparison: null,
        status: "upcoming",
        note: "Sample registrations so far",
      },
    ],
  };
}
