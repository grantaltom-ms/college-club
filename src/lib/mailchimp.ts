import { formatDay, pacificCalendarDate } from "./dates";

/** One sent email campaign, with counts only. No subscriber names or addresses ever pass through here. */
export interface Campaign {
  id: string;
  title: string;
  subject: string;
  /** YYYY-MM-DD in America/Los_Angeles. Mailchimp's send_time is an instant; Tuesday 5:30 pm Pacific stays on Tuesday. */
  sentOn: string;
  sent: number;
  bounces: number;
  delivered: number;
  uniqueOpens: number;
  /** Opens with Apple privacy and bot opens removed, or null when Mailchimp has no filtered figure. */
  filteredOpens: number | null;
  uniqueClicks: number;
  unsubscribes: number;
  weekly: boolean;
}

export interface EmailData {
  source: "live" | "sample";
  /** Date of the newest campaign. */
  through: string;
  campaigns: Campaign[];
}

/* ---------- Reading Mailchimp's reports ---------- */

interface Report {
  id?: string;
  campaign_title?: string;
  subject_line?: string;
  send_time?: string;
  emails_sent?: number;
  unsubscribed?: number;
  bounces?: { hard_bounces?: number; soft_bounces?: number; syntax_errors?: number };
  opens?: { unique_opens?: number; proxy_excluded_unique_opens?: number };
  clicks?: { unique_subscriber_clicks?: number; unique_clicks?: number };
}

export function isWeekly(title: string, subject: string): boolean {
  return /watercooler/i.test(`${title} ${subject}`);
}

export function toCampaign(r: Report): Campaign | null {
  if (!r.id || !r.send_time || !r.emails_sent) return null;
  const sent = r.emails_sent;
  const bounces = (r.bounces?.hard_bounces ?? 0) + (r.bounces?.soft_bounces ?? 0) + (r.bounces?.syntax_errors ?? 0);
  const title = r.campaign_title ?? "";
  const subject = r.subject_line ?? "";
  const filtered = r.opens?.proxy_excluded_unique_opens;
  return {
    id: r.id,
    title,
    subject,
    sentOn: pacificCalendarDate(r.send_time),
    sent,
    bounces,
    delivered: Math.max(sent - bounces, 0),
    uniqueOpens: r.opens?.unique_opens ?? 0,
    // Mailchimp sends 0 for sends before it started filtering, so a zero is treated as "not available".
    filteredOpens: typeof filtered === "number" && filtered > 0 ? filtered : null,
    uniqueClicks: r.clicks?.unique_subscriber_clicks ?? r.clicks?.unique_clicks ?? 0,
    unsubscribes: r.unsubscribed ?? 0,
    weekly: isWeekly(title, subject),
  };
}

export function mailchimpConfig(env: Record<string, string | undefined> = process.env) {
  const key = env.MAILCHIMP_API_KEY;
  if (!key) return null;
  const dc = key.split("-")[1];
  if (!dc || !/^[a-z]+\d+$/.test(dc)) return null;
  return { key, dc, listId: env.MAILCHIMP_LIST_ID || "f5e1cad862", since: env.MAILCHIMP_SINCE || "2022-01-01" };
}

const FIELDS = [
  "total_items",
  "reports.id",
  "reports.list_id",
  "reports.campaign_title",
  "reports.subject_line",
  "reports.send_time",
  "reports.emails_sent",
  "reports.unsubscribed",
  "reports.bounces",
  "reports.opens.unique_opens",
  "reports.opens.proxy_excluded_unique_opens",
  "reports.clicks.unique_subscriber_clicks",
  "reports.clicks.unique_clicks",
].join(",");

/**
 * Where Mailchimp's API is. Tests may point it at a stand-in server with MAILCHIMP_API_BASE, which is obeyed only where
 * invented data is allowed and never on the live site.
 */
export function mailchimpBase(dc: string, env: Record<string, string | undefined> = process.env): string {
  const testBase = env.MAILCHIMP_API_BASE && (env.NODE_ENV !== "production" || env.CCS_ALLOW_SAMPLE_DATA === "1") && env.VERCEL_ENV !== "production";
  return testBase ? env.MAILCHIMP_API_BASE!.replace(/\/$/, "") : `https://${dc}.api.mailchimp.com/3.0`;
}

/** Reads every sent campaign for one audience from Mailchimp, read-only. */
export async function loadCampaigns(cfg: NonNullable<ReturnType<typeof mailchimpConfig>>): Promise<Campaign[]> {
  const out: Campaign[] = [];
  const auth = "Basic " + Buffer.from(`ccs:${cfg.key}`).toString("base64");
  for (let offset = 0; offset < 5000; offset += 500) {
    const url =
      `${mailchimpBase(cfg.dc)}/reports?count=500&offset=${offset}` +
      `&since_send_time=${cfg.since}T00:00:00%2B00:00&fields=${FIELDS}`;
    const res = await fetch(url, { headers: { Authorization: auth }, next: { revalidate: 3600 } });
    if (!res.ok) throw new Error(`Mailchimp answered ${res.status}`);
    const body = (await res.json()) as { total_items?: number; reports?: (Report & { list_id?: string })[] };
    for (const r of body.reports ?? []) {
      if (r.list_id && r.list_id !== cfg.listId) continue;
      const c = toCampaign(r);
      if (c) out.push(c);
    }
    if (offset + 500 >= (body.total_items ?? 0)) break;
  }
  return out.sort((a, b) => a.sentOn.localeCompare(b.sentOn));
}

/* ---------- Numbers for the page ---------- */

export interface Summary {
  label: string;
  campaigns: number;
  delivered: number;
  openRate: number;
  clickRate: number;
  unsubRate: number;
}

const pct = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0);

export function summarize(label: string, list: Campaign[]): Summary {
  const delivered = list.reduce((s, c) => s + c.delivered, 0);
  return {
    label,
    campaigns: list.length,
    delivered,
    openRate: pct(list.reduce((s, c) => s + c.uniqueOpens, 0), delivered),
    clickRate: pct(list.reduce((s, c) => s + c.uniqueClicks, 0), delivered),
    unsubRate: pct(list.reduce((s, c) => s + c.unsubscribes, 0), delivered),
  };
}

export function byYear(campaigns: Campaign[]): Summary[] {
  const years = [...new Set(campaigns.map((c) => c.sentOn.slice(0, 4)))].sort();
  return years.map((y) => summarize(y, campaigns.filter((c) => c.sentOn.startsWith(y))));
}

export function weeklyVsOther(campaigns: Campaign[]): Summary[] {
  return [
    summarize("Weekly Watercooler", campaigns.filter((c) => c.weekly)),
    summarize("Everything else", campaigns.filter((c) => !c.weekly)),
  ];
}

/** "2024-02-14" -> "2024 Q1". */
export function quarterOf(day: string): string {
  const month = Number(day.slice(5, 7));
  return `${day.slice(0, 4)} Q${Math.ceil(month / 3)}`;
}

/** Watercooler results by calendar quarter, oldest first. One kind of email, so the trend is not muddied by one-off sends. */
export function weeklyByQuarter(campaigns: Campaign[]): Summary[] {
  const weekly = campaigns.filter((c) => c.weekly);
  const quarters = [...new Set(weekly.map((c) => quarterOf(c.sentOn)))].sort();
  return quarters.map((q) => summarize(q, weekly.filter((c) => quarterOf(c.sentOn) === q)));
}

export const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** Watercooler results by month of the year, all years pooled: does the newsletter land differently in the off season? */
export function weeklyByMonthOfYear(campaigns: Campaign[]): Summary[] {
  const weekly = campaigns.filter((c) => c.weekly);
  return MONTH_LABELS.map((label, i) =>
    summarize(label, weekly.filter((c) => Number(c.sentOn.slice(5, 7)) === i + 1)),
  );
}

export interface ListPoint {
  id: string;
  sentOn: string;
  delivered: number;
  bounces: number;
  unsubscribes: number;
  /** True when more than half a percent of the delivered emails unsubscribed: a send worth asking about. */
  spike: boolean;
}

/** Delivered count per Watercooler for the most recent sends, oldest first. The delivered count is the best proxy for list size. */
export function listSize(campaigns: Campaign[], count: number): ListPoint[] {
  return campaigns
    .filter((c) => c.weekly)
    .slice(-count)
    .map((c) => ({
      id: c.id,
      sentOn: c.sentOn,
      delivered: c.delivered,
      bounces: c.bounces,
      unsubscribes: c.unsubscribes,
      spike: pct(c.unsubscribes, c.delivered) > 0.5,
    }));
}

/**
 * The newest email that went to the whole list, whatever it was called. In some weeks the Tuesday email goes out under
 * another title ("Happy New Year!"), so the last Watercooler can be weeks old. An email counts as whole-list when it
 * reached at least 80% as many people as the last Watercooler; smaller sends (members only, a waitlist) do not.
 */
export function latestFullListEmail(campaigns: Campaign[]): Campaign | null {
  const weekly = campaigns.filter((c) => c.weekly).at(-1);
  if (!weekly) return null;
  return campaigns.filter((c) => c.weekly || c.delivered >= weekly.delivered * 0.8).at(-1) ?? weekly;
}

export interface ListJump {
  /** Delivered on the Watercooler before the jump and on the first one after it. */
  from: number;
  to: number;
  /** Date of the first send after the jump. */
  on: string;
  /** Watercoolers from the jump on, and how many of them had unsubscribes above half a percent. */
  sendsSince: number;
  spikesSince: number;
}

/** The biggest one-step rise in list size, when the list grew by at least 30% between two Watercoolers in a row. */
export function listJump(points: ListPoint[]): ListJump | null {
  let best: ListJump | null = null;
  let bestRatio = 1.3;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1].delivered;
    const ratio = prev ? points[i].delivered / prev : 0;
    if (ratio >= bestRatio) {
      bestRatio = ratio;
      const since = points.slice(i);
      best = { from: prev, to: points[i].delivered, on: points[i].sentOn, sendsSince: since.length, spikesSince: since.filter((p) => p.spike).length };
    }
  }
  return best;
}

/** One email sent to two segments on the same day shows up as two sends; this adds them back into one row. */
export function mergeSegments(campaigns: Campaign[]): Campaign[] {
  const merged = new Map<string, Campaign>();
  for (const c of campaigns) {
    const key = `${c.sentOn}|${(c.subject || c.title).trim().toLowerCase()}`;
    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, { ...c });
      continue;
    }
    prev.sent += c.sent;
    prev.bounces += c.bounces;
    prev.delivered += c.delivered;
    prev.uniqueOpens += c.uniqueOpens;
    prev.filteredOpens = prev.filteredOpens === null || c.filteredOpens === null ? null : prev.filteredOpens + c.filteredOpens;
    prev.uniqueClicks += c.uniqueClicks;
    prev.unsubscribes += c.unsubscribes;
  }
  return [...merged.values()];
}

/** Lowest and highest month for the Watercooler click rate, all years pooled. */
export function seasonRange(months: Summary[]): { low: Summary; high: Summary } | null {
  const used = months.filter((m) => m.campaigns > 0);
  if (used.length < 2) return null;
  const sorted = [...used].sort((a, b) => a.clickRate - b.clickRate);
  return { low: sorted[0], high: sorted[sorted.length - 1] };
}

/** Watercooler click rate for the newest finished quarter (by `through`) and the same quarter a year before. */
export function quarterVsYearAgo(quarters: Summary[], through?: string): { now: Summary; yearAgo: Summary | null } | null {
  const finished = (label: string) => {
    if (!through) return true;
    const [y, q] = label.split(" Q").map(Number);
    const endMonth = q * 3;
    const end = `${y}-${String(endMonth).padStart(2, "0")}-${String(new Date(Date.UTC(y, endMonth, 0)).getUTCDate()).padStart(2, "0")}`;
    return end <= through;
  };
  const done = quarters.filter((s) => finished(s.label));
  const now = done[done.length - 1];
  if (!now) return null;
  const [y, q] = now.label.split(" ");
  const yearAgo = quarters.find((s) => s.label === `${Number(y) - 1} ${q}`) ?? null;
  return { now, yearAgo };
}

export const clickRate = (c: Campaign) => pct(c.uniqueClicks, c.delivered);
export const openRate = (c: Campaign) => pct(c.uniqueOpens, c.delivered);
export const filteredOpenRate = (c: Campaign) => (c.filteredOpens === null ? null : pct(c.filteredOpens, c.delivered));
export const unsubRate = (c: Campaign) => pct(c.unsubscribes, c.delivered);

/** Best and worst by click rate, ignoring small sends where one click swings the rate. */
export function extremes(campaigns: Campaign[], count: number, minDelivered = 100) {
  const ranked = mergeSegments(campaigns).filter((c) => c.delivered >= minDelivered).sort((a, b) => clickRate(b) - clickRate(a));
  return { best: ranked.slice(0, count), worst: ranked.slice(-count).reverse() };
}

export interface FilteredSummary {
  campaigns: number;
  since: string;
  rawOpenRate: number;
  filteredOpenRate: number;
}

/** Compares raw and filtered opens across the sends that have both. */
export function filteredSummary(campaigns: Campaign[]): FilteredSummary | null {
  const both = campaigns.filter((c) => c.filteredOpens !== null);
  if (both.length === 0) return null;
  const delivered = both.reduce((s, c) => s + c.delivered, 0);
  return {
    campaigns: both.length,
    since: both[0].sentOn,
    rawOpenRate: pct(both.reduce((s, c) => s + c.uniqueOpens, 0), delivered),
    filteredOpenRate: pct(both.reduce((s, c) => s + (c.filteredOpens ?? 0), 0), delivered),
  };
}

export function recentSends(campaigns: Campaign[], count: number): Campaign[] {
  return campaigns.slice(-count).reverse();
}

export const fmtPct = (n: number) => `${n.toFixed(n < 10 ? 1 : 0)}%`;
export const fmtDate = (d: string) => formatDay(d, true);

/* ---------- Sample data for development and tests ---------- */

export function sampleEmail(): EmailData {
  const campaigns: Campaign[] = [];
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const start = Date.UTC(2022, 0, 4);
  for (let i = 0; i < 200; i++) {
    const weekly = i % 3 !== 2;
    const day = new Date(start + Math.round(i * 8.7 * 86_400_000)).toISOString().slice(0, 10);
    if (day > "2026-10-06") break;
    const delivered = Math.round((day >= "2026-08-12" ? 1700 : 1000) * (0.9 + rand() * 0.2));
    campaigns.push({
      id: `s${i}`,
      title: weekly ? `Weekly Watercooler ${day}` : `Notice ${i}`,
      subject: weekly ? "Watercooler" : `Notice ${i}`,
      sentOn: day,
      sent: delivered + 10,
      bounces: 10,
      delivered,
      uniqueOpens: Math.round(delivered * (0.55 + rand() * 0.15)),
      filteredOpens: day >= "2026-07-22" ? Math.round(delivered * 0.33) : null,
      uniqueClicks: Math.round(delivered * (weekly ? 0.02 + rand() * 0.02 : rand() * 0.2)),
      unsubscribes: Math.round(rand() * 2),
      weekly,
    });
  }
  return { source: "sample", through: campaigns[campaigns.length - 1].sentOn, campaigns };
}
