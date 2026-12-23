-- STEP 2 of 2: the complete event database (tables, functions, access rules, realtime, storage).
-- Existing project: run reset_existing_project.sql first. Brand-new project: run only this file.
-- Dashboard > SQL Editor > paste this whole file > Run.
-- It is one transaction, so if any line fails nothing is changed.

begin;

do $$ begin
  if to_regclass('public.attendees') is not null then
    raise exception 'The event tables already exist. Run reset_existing_project.sql first (it deletes the current event data).';
  end if;
end $$;

-- ============================================================ Names
-- Same rule as cleanName() in src/lib/names.ts: collapse every run of spaces to one, then trim.
-- The odd characters are the ones JavaScript also counts as spaces (non-breaking space and so on).
create function public.clean_name(p_name text)
returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(normalize(p_name, NFC), '[\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+', ' ', 'g'));
$$;

-- What makes two names "the same": cleaned and lower-cased. The unique index below uses this.
create function public.normalize_name(p_name text)
returns text language sql immutable set search_path = '' as $$
  select lower(public.clean_name(p_name));
$$;

-- ============================================================ Tables
create table public.attendees (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(public.clean_name(full_name)) between 2 and 80),
  raffle_eligible boolean not null default true,   -- false = on the wall, but never drawn
  checked_in_at timestamptz not null default now(),
  announced_at timestamptz                         -- set when the selfie is saved; the wall shows them from then on
);
create unique index attendees_name_unique on public.attendees (public.normalize_name(full_name));

-- Private details of each guest. Kept apart from attendees because attendees is readable by everyone.
create table public.attendee_media (
  attendee_id uuid primary key references public.attendees(id) on delete cascade,
  folder uuid not null unique default gen_random_uuid(), -- secret upload key for that guest
  device_id text,                                        -- phone that registered them; empty for guests added by an admin
  face_path text,
  sound_path text,
  thumb text                                             -- small face picture for the wall
);

create unique index attendee_media_device_unique on public.attendee_media (device_id); -- one registration per phone

create table public.prizes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.draws (
  id uuid primary key default gen_random_uuid(),
  prize_id uuid references public.prizes(id) on delete set null,
  winner_id uuid not null references public.attendees(id) on delete cascade,
  seed bigint not null,
  created_at timestamptz not null default now()
);
create unique index draws_winner_unique on public.draws (winner_id); -- nobody wins twice
create unique index draws_prize_unique on public.draws (prize_id);   -- each prize drawn once

-- ============================================================ Access
-- Row Level Security. "authenticated" is the admin: create exactly one user and turn off sign-ups.
alter table public.attendees      enable row level security;
alter table public.attendee_media enable row level security;
alter table public.prizes         enable row level security;
alter table public.draws          enable row level security;

create policy "public read attendees" on public.attendees for select to anon, authenticated using (true);
create policy "public read prizes"    on public.prizes    for select to anon, authenticated using (true);
create policy "public read draws"     on public.draws     for select to anon, authenticated using (true);

create policy "admin attendees" on public.attendees      for all to authenticated using (true) with check (true);
create policy "admin media"     on public.attendee_media for all to authenticated using (true) with check (true);
create policy "admin prizes"    on public.prizes         for all to authenticated using (true) with check (true);
create policy "admin void draws" on public.draws         for delete to authenticated using (true);
-- No insert or update on draws, even for the admin: winners come only from draw_winner().

-- Written out in full so it does not depend on the project's default privileges.
revoke all on public.attendees, public.attendee_media, public.prizes, public.draws from anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant select on public.attendees, public.prizes, public.draws to anon;
grant select, insert, update, delete on public.attendees, public.attendee_media, public.prizes to authenticated;
grant select, delete on public.draws to authenticated;
grant all on public.attendees, public.attendee_media, public.prizes, public.draws to service_role; -- scripts/seed.mjs

-- ============================================================ Functions
-- Guests register only through check_in(). Returns {status, folder}:
--   OK           registered, or the same phone and name coming back to finish the selfie. folder = upload key.
--   ALREADY      the name is taken by someone else. No folder, so nobody can replace their photo.
--   DEVICE_USED  this phone already registered another guest. name = that guest.
--   BAD_NAME     shorter than 2 or longer than 80 characters.
--   BAD_DEVICE   no usable device id was sent.
create function public.check_in(p_name text, p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  nm text := clean_name(coalesce(p_name, ''));
  a uuid;
  f uuid;
  prev text;
begin
  if char_length(nm) not between 2 and 80 then return jsonb_build_object('status', 'BAD_NAME'); end if;
  if p_device is null or char_length(p_device) not between 16 and 64 then return jsonb_build_object('status', 'BAD_DEVICE'); end if;

  begin
    insert into attendees (full_name) values (nm) returning id into a;
    insert into attendee_media (attendee_id, device_id) values (a, p_device) returning folder into f;
    return jsonb_build_object('status', 'OK', 'folder', f);
  exception when unique_violation then
    null; -- 23505: name or phone already used (also covers two taps or two phones racing). Nothing was saved.
  end;

  select t.full_name, m.folder into prev, f
    from attendee_media m join attendees t on t.id = m.attendee_id
   where m.device_id = p_device;
  if not found then return jsonb_build_object('status', 'ALREADY'); end if;
  if normalize_name(prev) = normalize_name(nm) then return jsonb_build_object('status', 'OK', 'folder', f); end if;
  return jsonb_build_object('status', 'DEVICE_USED', 'name', prev);
end $$;

-- What this phone has registered, or null. Lets the page catch up after an admin renames or removes the guest.
create function public.my_registration(p_device text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', t.full_name, 'folder', m.folder, 'has_selfie', m.face_path is not null)
  from attendee_media m join attendees t on t.id = m.attendee_id
  where m.device_id = p_device;
$$;

-- The raffle. Picks the winner here, not in the browser, and saves it before anything is shown.
-- In the pool: raffle_eligible, has a selfie, has not won yet. Every guest has the same chance:
-- gen_random_uuid() uses the database's cryptographic random generator.
-- Returns {status, winner_id, seed, entrants, face_path, thumb}, status OK, EMPTY or PRIZE_UNAVAILABLE.
create function public.draw_winner(p_prize uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  ids uuid[];
  win uuid;
  sd bigint;
begin
  perform pg_advisory_xact_lock(hashtext('draw_winner')); -- one draw at a time

  if p_prize is not null and (not exists (select 1 from prizes where id = p_prize)
                              or exists (select 1 from draws where prize_id = p_prize)) then
    return jsonb_build_object('status', 'PRIZE_UNAVAILABLE');
  end if;

  select array_agg(a.id) into ids
    from attendees a join attendee_media m on m.attendee_id = a.id
   where a.raffle_eligible and m.face_path is not null
     and not exists (select 1 from draws d where d.winner_id = a.id);
  if ids is null then return jsonb_build_object('status', 'EMPTY'); end if;

  select u.id into win from unnest(ids) as u(id) order by gen_random_uuid() limit 1;
  sd := ('x' || left(gen_random_uuid()::text, 7))::bit(28)::int; -- replays the same battle animation; does not affect who wins
  insert into draws (prize_id, winner_id, seed) values (p_prize, win, sd);

  return jsonb_build_object(
    'status', 'OK', 'winner_id', win, 'seed', sd,
    'entrants', (select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.full_name) order by a.id) from attendees a where a.id = any (ids)),
    'face_path', (select face_path from attendee_media where attendee_id = win),
    'thumb', (select thumb from attendee_media where attendee_id = win));
end $$;

-- Used by the storage policy below: a real guest folder, at most 12 files in it.
create function public.media_upload_allowed(p_name text)
returns boolean language sql security definer set search_path = public as $$
  select exists (select 1 from attendee_media where folder::text = split_part(p_name, '/', 1))
     and (select count(*) from storage.objects
          where bucket_id = 'selfies' and split_part(name, '/', 1) = split_part(p_name, '/', 1)) < 12;
$$;

create function public.save_media(p_folder uuid, p_face text, p_sound text, p_thumb text default null)
returns void language sql security definer set search_path = public as $$
  update attendee_media set
    face_path = p_face,
    sound_path = p_sound,
    thumb = coalesce(case when p_thumb like 'data:image/jpeg;base64,%' and length(p_thumb) < 60000 then p_thumb end, thumb)
  where folder = p_folder
    and p_face like p_folder::text || '/%'
    and (p_sound is null or p_sound like p_folder::text || '/%');
$$;

-- Puts the guest on the wall. Called right after their selfie is saved.
create function public.announce_arrival(p_folder uuid)
returns void language sql security definer set search_path = public as $$
  update attendees a set announced_at = now()
  from attendee_media m
  where m.folder = p_folder and m.attendee_id = a.id and a.announced_at is null;
$$;

-- The wall (no login) reads the small thumbnail only. Full-size photos stay admin-only.
create function public.wall_face(p_attendee uuid)
returns text language sql stable security definer set search_path = public as $$
  select thumb from attendee_media where attendee_id = p_attendee;
$$;

-- Supabase gives new functions to anon and authenticated by default, so take that away by name, then grant.
revoke all on function
  public.clean_name(text), public.normalize_name(text), public.check_in(text, text), public.my_registration(text),
  public.draw_winner(uuid), public.media_upload_allowed(text), public.save_media(uuid, text, text, text),
  public.announce_arrival(uuid), public.wall_face(uuid)
  from public, anon, authenticated;
grant execute on function public.clean_name(text), public.normalize_name(text) to authenticated, service_role; -- used by the name index
grant execute on function public.draw_winner(uuid) to authenticated; -- admin only
grant execute on function
  public.check_in(text, text), public.my_registration(text), public.media_upload_allowed(text),
  public.save_media(uuid, text, text, text), public.announce_arrival(uuid), public.wall_face(uuid)
  to anon, authenticated;

-- No triggers are needed.

-- ============================================================ Realtime (live wall and raffle count)
alter publication supabase_realtime add table public.attendees;
alter publication supabase_realtime add table public.draws;

-- ============================================================ Storage
-- Creates the two buckets, or corrects their settings if they already exist. Files inside are kept.
--   music    PUBLIC   raffle song, wall music, arrival sound
--   selfies  PRIVATE  guest photos, 512 KB each
insert into storage.buckets (id, name, public) values ('music', 'music', true)
  on conflict (id) do update set public = excluded.public;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('selfies', 'selfies', false, 524288, array['image/jpeg', 'audio/wav'])
  on conflict (id) do update set
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public read music"    on storage.objects;
drop policy if exists "admin write music"    on storage.objects;
drop policy if exists "admin update music"   on storage.objects;
drop policy if exists "admin delete music"   on storage.objects;
drop policy if exists "guest upload selfies" on storage.objects;
drop policy if exists "admin read selfies"   on storage.objects;
drop policy if exists "admin delete selfies" on storage.objects;

create policy "public read music"  on storage.objects for select using (bucket_id = 'music');
create policy "admin write music"  on storage.objects for insert to authenticated with check (bucket_id = 'music');
create policy "admin update music" on storage.objects for update to authenticated using (bucket_id = 'music');
create policy "admin delete music" on storage.objects for delete to authenticated using (bucket_id = 'music');

create policy "guest upload selfies" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'selfies' and public.media_upload_allowed(name));
create policy "admin read selfies"   on storage.objects for select to authenticated using (bucket_id = 'selfies');
create policy "admin delete selfies" on storage.objects for delete to authenticated using (bucket_id = 'selfies');

commit;
