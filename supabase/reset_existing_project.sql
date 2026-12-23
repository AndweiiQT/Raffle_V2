-- STEP 1 of 2: clear the old event out of an EXISTING Supabase project. Then run schema.sql.
--
-- !! PERMANENTLY DELETES the event data below. Export anything you want to keep first.
-- Dashboard > SQL Editor > paste this whole file > Run.
--
-- Drops exactly these, and nothing else:
--
--   Tables (with their rows, indexes, RLS policies, triggers and realtime membership)
--     attendees, attendee_media, employees, checkin_failures, prizes, draws (the raffle winners)
--
--   Functions (every version of each)
--     old:  search_employees, business_units, verify_employee, start_media_upload
--     both: check_in, media_upload_allowed, save_media, announce_arrival, wall_face
--     new:  clean_name, normalize_name, my_registration, draw_winner   (so this file can be run again later)
--
--   Policies on storage.objects
--     public read music, admin write music, admin update music, admin delete music,
--     guest upload selfies, admin read selfies, admin delete selfies
--
--   Views and triggers: the old version had none. There was no wall posts table either
--   (the wall reads attendees) and no separate winners table (winners are in draws).
--
-- Not touched: the auth schema (your admin login keeps working), the storage buckets, and the
-- files inside them. SQL cannot delete Storage files; see the README for what to remove by hand.
--
-- It is one transaction and does not use CASCADE: if something not listed here depends on one of
-- these tables, the script stops with its name and changes nothing.

begin;

-- Storage policies first: one of them uses media_upload_allowed().
drop policy if exists "public read music"    on storage.objects;
drop policy if exists "admin write music"    on storage.objects;
drop policy if exists "admin update music"   on storage.objects;
drop policy if exists "admin delete music"   on storage.objects;
drop policy if exists "guest upload selfies" on storage.objects;
drop policy if exists "admin read selfies"   on storage.objects;
drop policy if exists "admin delete selfies" on storage.objects;

-- In one statement, so the links between these tables don't matter.
drop table if exists
  public.draws,
  public.prizes,
  public.attendee_media,
  public.checkin_failures,
  public.attendees,
  public.employees;

-- By name, whatever the parameters: the old migrations left different versions behind.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in (
        'search_employees', 'business_units', 'verify_employee', 'start_media_upload',
        'check_in', 'media_upload_allowed', 'save_media', 'announce_arrival', 'wall_face',
        'clean_name', 'normalize_name', 'my_registration', 'draw_winner')
  loop
    execute 'drop function ' || f;
  end loop;
end $$;

commit;

-- Read-only: whatever is still in the project's public schema, plus remaining storage policies.
-- "No rows" means it is clean. Anything listed was not made by this app, so it was left alone.
select 'table or view' as kind, c.relname::text as name
  from pg_class c
 where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
   and not exists (select 1 from pg_depend d where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e')
union all
select 'function', p.oid::regprocedure::text
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
union all
select 'storage policy', policyname::text
  from pg_policies where schemaname = 'storage' and tablename = 'objects'
order by 1, 2;
