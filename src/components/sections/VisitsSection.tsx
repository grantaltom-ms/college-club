"use client";

import { ChartCard } from "@/components/ChartCard";
import { ColumnChart } from "@/components/ColumnChart";
import { WithData } from "@/components/DataProvider";
import { StackedBarChart } from "@/components/StackedBarChart";
import { useElementWidth } from "@/components/useElementWidth";
import { closureNote } from "@/lib/closures";
import { formatDay } from "@/lib/dates";
import { BAND_COLORS, BAND_LABELS, bandSummary, dataRange, fmtInt, headline, percent, quietByJoined, visitsByType, WORK_DAYS_OFTEN, WORK_DAYS_WEEKLY, workFromClub, workPeriodRange } from "@/lib/stats";
import { BAND_ORDER, type DashboardData } from "@/lib/types";

const SERIES_COLORS = BAND_ORDER.map((b) => BAND_COLORS[b]);
const percentTick = (n: number) => `${n}%`;

/** The body of the Visits dashboard page, without its heading, so a committee page can show it too. */
export function VisitsSection() {
  return (
    <>
      <WithData>{(data) => <Visits data={data} />}</WithData>
    </>
  );
}

function Visits({ data }: { data: DashboardData }) {
  const rows = bandSummary(data.members);
  const h = headline(data.members);
  const wfc = workFromClub(data.members);
  const workWeeks = data.workPeriod ? workPeriodRange(data.workPeriod) : null;
  const widest = Math.max(1, ...rows.map((r) => r.members));
  const types = visitsByType(data.members);
  const cohorts = quietByJoined(data.members, data.dataThrough);
  const rosterNote = data.roster.asOf ? `Roster: ${data.roster.source}, ${formatDay(data.roster.asOf, true)}.` : `Roster: ${data.roster.source}.`;
  const complete = cohorts.filter((c) => !c.partial && c.members > 0);
  const quietest = complete.reduce<(typeof cohorts)[number] | null>((a, c) => (a === null || c.quietShare > a.quietShare ? c : a), null);
  const steadiest = complete.reduce<(typeof cohorts)[number] | null>((a, c) => (a === null || c.quietShare < a.quietShare ? c : a), null);
  const cohortTitle =
    quietest && steadiest && quietest.key !== steadiest.key
      ? `Members who joined ${quietest.phrase} are the quietest (${quietest.quietShare}% under once a month); those who joined ${steadiest.phrase} are the most regular (${steadiest.quietShare}%)`
      : "Share who visit under once a month, by when they joined";
  const closed = closureNote(`${data.dataThrough.slice(0, 4)}-01-01`, data.dataThrough);
  const typeNote = (t: (typeof types)[number]) => `${t.quietShare}% under once a month`;

  return (
    <>
      <p className="page-sub">
        {dataRange(data)}. Door entries and reservations for {fmtInt(h.total)} paying members.{" "}
        <span data-testid="roster-note">{rosterNote}</span>
        {closed && <span data-testid="closure-note"> {closed}</span>}
      </p>
      {data.source === "sample" && (
        <p className="sample-banner" role="note">
          Sample data. These are made-up members for testing, not the real club.
        </p>
      )}

      <div className="stack">
        <section className="hero" aria-label="Headline">
          <p className="hero-number num">{fmtInt(h.quiet)}</p>
          <div className="hero-copy">
            <p className="hero-lead">
              of {fmtInt(h.total)} members visited less than once a month.
            </p>
            <p className="hero-support">
              {h.noVisitsDetail} The other {fmtInt(h.quiet - h.noVisits)} came in, but rarely.
              {h.notStarted > 0 && <> {fmtInt(h.notStarted)} new members haven&rsquo;t started yet, so they are not in the {fmtInt(h.quiet)}.</>}
            </p>
          </div>
        </section>

        <section className="card" aria-labelledby="bands-title">
          <div className="card-head">
            <div>
              <h2 className="card-title" id="bands-title">
                {fmtInt(h.regulars)} regulars make {h.regularEntryShare}% of all member door entries
              </h2>
              <p className="card-sub">Members by how often they visit. A visit is any day with a door entry or a reservation of any kind.</p>
            </div>
          </div>
          <div className="bands num" role="table" aria-label="Members by how often they visit">
            <div className="band-head" role="row">
              <span role="columnheader">Visits</span>
              <span role="columnheader">Members</span>
              <span role="columnheader">Door entries</span>
            </div>
            {rows.map((r) => (
              <div className="band-row" role="row" key={r.band} data-band={r.band}>
                <span className="band-name" role="cell">
                  {r.label}
                </span>
                <span className="band-bar-area" role="cell">
                  <span
                    className="band-bar"
                    style={{ width: `${(r.members / widest) * 70}%`, background: BAND_COLORS[r.band] }}
                    aria-hidden="true"
                  />
                  <span className="band-count">
                    {fmtInt(r.members)} <small>{r.memberShare}%</small>
                  </span>
                </span>
                <span className="band-entries" role="cell">
                  {fmtInt(r.doorEntries)}
                  <small>{r.entryShare}% of member entries</small>
                </span>
              </div>
            ))}
            {h.notStarted > 0 && (
              <div className="band-row" role="row" data-band="Not started yet">
                <span className="band-name" role="cell">
                  Not started yet
                </span>
                <span className="band-bar-area" role="cell">
                  <span
                    className="band-bar"
                    style={{ width: `${(h.notStarted / widest) * 70}%`, background: "#d4dbde" }}
                    aria-hidden="true"
                  />
                  <span className="band-count">
                    {fmtInt(h.notStarted)} <small>{percent(h.notStarted, h.total)}%</small>
                  </span>
                </span>
                <span className="band-entries" role="cell">
                  <small>Joined this year, no visit yet. Not counted as rarely visiting.</small>
                </span>
              </div>
            )}
          </div>
        </section>

        <ChartCard
          title={`Under once a month: ${types.map((t) => `${t.type} ${t.quietShare}%`).join(", ")}`}
          subtitle="Each bar is one membership type, split by how often those members visit. New members who haven't started are left out."
          legend={BAND_ORDER.map((b, i) => ({ label: BAND_LABELS[b], color: SERIES_COLORS[i] }))}
          table={{
            headers: ["Membership type", "Members", ...BAND_ORDER.map((b) => BAND_LABELS[b]), "Under 1 a month"],
            rows: types.map((t) => [t.type, fmtInt(t.members), ...t.counts.map(fmtInt), `${t.quietShare}%`]),
          }}
        >
          <StackedBarChart
            ariaLabel="Visit groups by membership type"
            colors={SERIES_COLORS}
            rows={types.map((t) => ({
              key: t.type,
              label: t.type,
              note: typeNote(t),
              values: t.counts,
              tooltip: [
                `${t.type}: ${t.quietShare}% under once a month`,
                `${fmtInt(t.members)} members`,
                ...BAND_ORDER.map((b, i) => `${BAND_LABELS[b]}: ${fmtInt(t.counts[i])}`),
              ] as [string, ...string[]],
            }))}
          />
        </ChartCard>

        <ChartCard
          title={cohortTitle}
          subtitle="Share who visit under once a month, by when their membership record was created. Members who joined before October 2019 are grouped together because the member list only holds one date for them. New members who haven't started are left out."
          table={{
            headers: ["Joined", "Members", "Under 1 a month", "Share", "Not started yet"],
            rows: cohorts.map((c) => [c.label, fmtInt(c.members), fmtInt(c.quiet), `${c.quietShare}%`, fmtInt(c.notStarted)]),
          }}
        >
          <CohortChart cohorts={cohorts} />
        </ChartCard>

        <section className="card" aria-labelledby="work-title" data-testid="work-from-club">
          <div className="card-head">
            <div>
              <h2 className="card-title" id="work-title">
                {wfc.loaded
                  ? `${fmtInt(wfc.working)} members work from the club once a week or more`
                  : "Who works from the club has not been loaded yet"}
              </h2>
              {wfc.loaded && (
                <p className="card-sub">
                  That is {wfc.workingShareOfAll}% of all {fmtInt(wfc.total)} members.{workWeeks ? ` Weeks of ${workWeeks}.` : ""}
                </p>
              )}
            </div>
          </div>
          {wfc.loaded && (
            <p className="multi-line" data-testid="work-often">
              <strong data-testid="work-often-count">{fmtInt(wfc.often)}</strong> of them work from the club twice a week or
              more.
            </p>
          )}
          <details className="how">
            <summary>How we tell</summary>
            <p>
              A work day is a weekday when a member either booked a work space or the club room for a time between 8 am
              and 5 pm, or came through the front door between 8 am and 5 pm and had no gym, boat or dock booking that
              day. A member who averages {WORK_DAYS_WEEKLY} work day a week or more counts as working from the club, and{" "}
              {WORK_DAYS_OFTEN} a week or more as doing it often. The front door records people coming in, not going
              out, so this cannot tell how long anyone stayed, and someone who uses the gym without booking it looks the
              same as someone at a desk. It is a good estimate, not a count.
            </p>
          </details>
        </section>

        <aside className="callout" aria-label="How we count">
          <h3>How we count</h3>
          <p>
            Members are the paying members on the QuickBooks member list, one record per household. Door entries come
            from the front-door fobs and bookings from the reservation system.
          </p>
          <p>
            The systems share no ID, so members are matched to their visits by name. A household with one set of
            visits counts once. Members with a door fob but no reservation record use door entries as visit days, which
            is approximate. Members with no record of any kind count as no visits. People who are in the reservation
            system but not on QuickBooks are not counted.
          </p>
          <p>
            New members who joined this year and haven&rsquo;t visited yet came off the waitlist and haven&rsquo;t started, so
            they are shown on their own and left out of the &ldquo;rarely visit&rdquo; counts.
          </p>
          <p>
            {fmtInt(h.withoutFob)} members have no door fob on file. Their visits show up only when they make a
            reservation, so they can look quieter than they are.
          </p>
        </aside>
      </div>
    </>
  );
}

function CohortChart({ cohorts }: { cohorts: ReturnType<typeof quietByJoined> }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  // On a phone the group names shrink so they do not overlap, and a star marks the partial year.
  const short = width > 0 && width < 520;
  return (
    <div ref={ref}>
      <ColumnChart
        ariaLabel="Share of members who visit under once a month, by when they joined"
        columns={cohorts.map((c) => ({
          key: c.key,
          xLabel: short ? c.shortLabel : c.label,
          value: c.quietShare,
          emphasis: !c.partial,
          tooltip: [
            `${c.quietShare}% under once a month`,
            `${fmtInt(c.quiet)} of ${fmtInt(c.members)} members who joined ${c.phrase}`,
            ...(c.partial ? ["The year is not over, so this is partial"] : []),
          ] as [string, ...string[]],
        }))}
        baseColor="#a7b3b9"
        emphasisColor="#2b3a42"
        maxValue={50}
        tick={percentTick}
      />
      {short && <p className="card-sub">* 2026 is not over yet, so that group is partial.</p>}
    </div>
  );
}
