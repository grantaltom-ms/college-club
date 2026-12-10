-- members: one row per member usage record (visit days, door entries, iCrew bookings).
-- The rows hold member names, so they are never committed; they are loaded in the
-- Supabase SQL editor from a load file kept outside the repo.
--
-- Nov 2026: the monthly visit-day columns run to November. Running this file adds
-- the two new columns to a table made before then; it is safe to run again.
-- A table that does not have them yet reads as no visits in October and November.

alter table public.members add column if not exists visit_days_2026_10 integer;
alter table public.members add column if not exists visit_days_2026_11 integer;

-- Dec 2026: December visit days (the first load covers Dec 1 to 9, a part month).
-- A table without the column reads as no visits in December.
alter table public.members add column if not exists visit_days_2026_12 integer;

-- Dec 2026: who works from the club. A work day is a weekday with a work space or club room
-- booking that overlaps 8am to 5pm, or a front-door arrival between 8am and 5pm with no gym,
-- boat or dock booking that day. The figures are worked out from the door log and the
-- reservation export outside the repo (they hold names) and loaded with a file kept outside it.
-- work_days_per_week is the member's average over the weeks from work_days_from (a Monday)
-- to work_days_through (a Sunday); every loaded row carries the same two dates.
-- A table without these columns reads as "not loaded yet".

alter table public.members add column if not exists work_days_per_week numeric;
alter table public.members add column if not exists work_days_from date;
alter table public.members add column if not exists work_days_through date;
