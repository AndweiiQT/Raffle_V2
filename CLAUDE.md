# CLAUDE.md

Guidance for AI agents working in this repo. Read this first, then the files it points to.

## What this is

**Event check-in + battle royale raffle** (package name `event-checkin-raffle`). Event name, date, venue and colours live in `src/config/event.ts`; never hardcode them elsewhere.
Guests check in on their phones; a projector wall shows the live guest list; an admin runs a prize raffle that plays out as a canvas "battle royale" where the last ship standing wins.

Stack: React 19 + Vite + TypeScript (strict) + react-router-dom 7 + Supabase (Postgres, Auth, Realtime, Storage). Deployed to Vercel/Netlify as a static SPA. There is no custom backend; all server logic lives in Supabase (RLS policies + SQL functions).

## Commands

| Task | Command |
|---|---|
| Dev server (exposes on LAN, for phone testing) | `npm run dev` |
| Typecheck + production build | `npm run build` (runs `tsc -b && vite build`) |
| Preview the build | `npm run preview` |
| Seed fake attendees | `npm run seed -- 120` (needs `SUPABASE_SERVICE_ROLE_KEY` in `.env`) |

There is **no test runner and no linter configured**. `npm run build` is the only automated check, so run it after every change. For anything touching the raffle, also eyeball `/demo?n=100` (works with no database).

Env vars (`.env`, see `.env.example`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` (seed script only).

## Routes

| Route | File | Auth | Purpose |
|---|---|---|---|
| `/checkin` (default; `*` redirects here) | `src/pages/CheckIn.tsx` | none | Guest types their full name, then takes a required selfie. One guest per phone |
| `/wall` | `src/pages/Wall.tsx` | none | Projector: live names, counter, QR code to `/checkin` |
| `/raffle` | `src/pages/Raffle.tsx` | admin | Projector: pick prize, run battle, reveal winner |
| `/admin` | `src/pages/Admin.tsx` | admin | Tabs: attendees, prizes, music, draws |
| `/demo?n=100` | `src/pages/Demo.tsx` | none | Offline rehearsal, fake names, no Supabase |

Routing and the config-error screen are in `src/main.tsx`. `AdminGate` (`src/components/AdminGate.tsx`) wraps admin routes with Supabase email/password login.

## Code map

```
src/
  main.tsx                 routes; shows ConfigError if env is bad (not on /demo)
  config/event.ts          EVENT SETTINGS: name, date, venue, colours
  lib/theme.ts             turns those colours into CSS variables; vite.config.ts injects them and the title into index.html
  lib/names.ts             cleanName(): same rule as clean_name() in schema.sql, keep them in step
  lib/supabase.ts          client, env validation (rejects service_role keys), shared types, song path
  hooks/useAttendees.ts    useAttendees() and useDraws(): fetch + Realtime subscriptions
  pages/                   one file per route (see above); Admin.tsx also holds its tab components
  components/
    SelfieStep.tsx         camera + upload step, used by check-in and by admin walk-ins
    BattleCanvas.tsx       fixed-timestep loop (60 Hz sim, rAF render) around the game engine
    WinnerReveal.tsx       winner screen with their selfie
    NamePlate.tsx          wall name plate (one design, gold/pink/violet accents by arrival order)
    Stage.tsx              StageBg, Marquee, EventTitle (shared theming)
    AdminGate.tsx          login wall
  game/
    engine.ts              deterministic battle simulation (pure, seeded)
    wallsound.ts           wall background music + arrival sound (ducking, mute, built-in fallback sound)
    pace.ts                raffle timeline: ships that should be alive at each second (edit PACE to retime the show)
    prng.ts                mulberry32 (seeded) + secureRandomInt/secureSeed (crypto; only /demo uses these two)
    renderer.ts            canvas drawing; visual-only, may use Math.random
    audio.ts               MP3 playback with fades + synthesized fanfare
  styles/glam.css          all styling (single global stylesheet, CSS variables on :root)
supabase/schema.sql        the whole database (run by hand)
supabase/reset_existing_project.sql  DELETES all event data so schema.sql can run again on the same project
scripts/seed.mjs           dev-only fake attendee inserter
```

## Data model (Supabase)

- `attendees`: checked-in people. `full_name` is unique after `normalize_name()` (case, spacing and Unicode form ignored). `raffle_eligible` (default true) keeps someone out of the draw when false; there is no admin control for it yet. Public read, admin write. Guests cannot insert directly.
- `attendee_media`: one row per attendee: secret upload `folder`, `device_id` (unique; empty for guests an admin added), selfie path, wall thumbnail. **Admin-only via RLS**; guests reach it only through functions.
- `prizes`: `name`, `sort_order` (draw order).
- `draws`: `winner_id` (unique), `prize_id` (unique), `seed`. Public read. Admin can delete (void) but not insert or update.
- Storage buckets: `music` (public read, admin write) and `selfies` (private; guests can only upload into their own folder).
- Realtime is enabled on `attendees` and `draws` only.

Admin RPC: `draw_winner(p_prize)` picks and saves a winner; returns `{status, winner_id, seed, entrants, face_path, thumb}` with status `OK`, `EMPTY` or `PRIZE_UNAVAILABLE`.

Guest-facing RPCs (all `security definer`, granted to `anon`):
- `check_in(p_name, p_device)`: returns `{status, folder, name}` with status `OK`, `ALREADY`, `DEVICE_USED`, `BAD_NAME` or `BAD_DEVICE`. The same phone re-entering its own name gets `OK` and its folder back, so it can finish its selfie.
- `my_registration(p_device)`: what this phone registered, or null. The check-in page trusts this over localStorage, so removing a guest in `/admin` frees their phone.
- `save_media`, `announce_arrival`: keyed by the secret folder. `wall_face`: thumbnail for the wall.

## Invariants: do not break these

1. **Raffle fairness order.** `draw_winner()` picks the winner in the database and saves it to `draws` in the same call; only then does `Raffle.tsx#start` play the animation. Never pick a winner in the browser, and never give anyone insert or update on `draws`.
2. **Engine determinism.** `engine.ts` must use only the seeded `rand` from `mulberry32(seed)`. Never use `Math.random`, `Date.now`, or anything non-deterministic there. `Math.random` is fine in `renderer.ts` because it never affects the outcome.
3. **Winner protection.** In `damage()`, the pre-chosen winner cannot drop below 1 HP; sudden death spares them, and nobody can be knocked out ahead of the pace.ts timeline. `draw_winner()` returns `entrants` sorted by `id` so entrant order is stable for a given seed. Don't change one without the other.
4. **No double wins.** Unique indexes on `draws(winner_id)` and `draws(prize_id)` are the real enforcement. Don't rely on UI checks alone. Voiding a draw (deleting the row) is what returns a winner to the pool.
5. **Folders and device IDs stay server-side.** `attendees` is publicly readable, so never move `folder` or `device_id` into it, and never return a folder for a name registered on another phone: either would let someone replace a guest's selfie.
6. **No secrets in the browser.** Never put a `service_role`/secret key in a `VITE_` variable. `lib/supabase.ts` has a guard for this; keep it.
7. **Database changes are run by hand** in the Supabase SQL Editor. Never run SQL against the project yourself. Once the event is live, ship changes as a new SQL file and keep `schema.sql` in step. New functions must be revoked from `anon` and `authenticated` by name, because Supabase grants them by default.

## Conventions

- TypeScript strict; function components with hooks; default exports for pages/components, named exports for hooks/helpers.
- Styling goes in `src/styles/glam.css` using the CSS variables generated from `src/config/event.ts` (`--gold`, `--pink`, `--night`, ...) and classes (`.page`, `.card`, `.btn`, `.kicker`, `.chrome`, `.marquee`). Inline `style` is used for one-off layout. Reuse `Stage.tsx` pieces for new screens so everything matches the glam rock theme.
- Data access is direct `supabase.from(...)` calls inside pages/components; there is no service layer or state library. Keep it that way unless asked.
- Admin screens use `alert`/`confirm`/`prompt` for quick feedback. Match that unless redesigning.
- Source files use **CRLF** line endings. Preserve them; don't reformat whole files.
- Keep the "Amp not plugged in" / glam voice for user-facing copy.

## Working in this repo

- Before changing raffle or engine code, re-read the invariants above. After changing it, run `npm run build` and watch `/demo?n=100` (try small `n` like 2, 3 and large like 300) to confirm a winner is always revealed.
- Before changing check-in or SQL, remember that `check_in` returns statuses; adding a new status means updating `MESSAGES` in `CheckIn.tsx`.
- The admin "Add walk-in" form inserts an attendee directly; this works only because admins have full RLS access. The unique name index still applies.
- The `/wall` and `/raffle` pages are meant for a projector at 1080p-ish; check layout on a large viewport, and `/checkin` on a phone-width viewport.

## Known rough edges (not bugs to "fix" unprompted)

- "Admin" means **any authenticated Supabase user**. RLS has no role check; safety relies on creating exactly one user and disabling sign-ups (README step 2).
- `Raffle.tsx` and `useAttendees` use plain `select('*')`, which Supabase caps at 1000 rows by default. Fine for a party, relevant if the headcount grows.
- `tsconfig.tsbuildinfo` is committed in the zip; it is a build artifact.
- **Pacing:** the show follows the timeline in `pace.ts` (defaults for 250-300 entrants: about 70 out in the first 10 s, then about 12.5 per second to the top 10, 6 s to the top 3, 5 s for the final three; about 39 s in total). The engine enforces it at normal playback speed: a brake in `damage()` refuses knock-outs that would put the field ahead of schedule, and a push hits the most damaged ship when it falls behind. Both depend only on entrant count and the simulation clock, so the engine stays deterministic and the winner is unaffected. Headless check (60+ seeds per size): within about 1 s of target at 250-300 entrants, winner survived every time.
- No tests exist for the engine, even though it is deterministic and easy to test.

## Your additions

<!-- Add project-specific rules, deployment details, event-day checklists, or task instructions below. -->

## Wall name plates
- `NamePlate.tsx` makes die-cut band-sign plates: 6 lettering fonts x 8 colour schemes x 4 ornaments, picked from a stable hash of the name. Cream sticker border + dark outline + extruded edge are the `.np` rules in `glam.css`.
- Check-in page sizing is height-based (`.page.checkin` block in `glam.css`) so it fits one screen with no scrolling.

## Screens and sizes
- The wall is drawn on a fixed 1920x1080 stage and scaled to any screen (`useFit`), so TVs of any size or shape show the same picture. The plate size auto-fits each page in `Wall.tsx`.
- Raffle screens use `zoom: var(--u)` (set by `useUnit`) to grow on big TVs. Phones use the normal layout.
- Admin tables scroll sideways inside `.tbl` on phones.
- Stage effects (disco ball, glitter, vignette) live in `StageBg` and the end of `glam.css`.

## Battle sound
- `game/sfx.ts` synthesizes all battle effects (blaster shot, hit, explosion, winner moment). No files, no sound toggle on the raffle screen. Guests no longer record a shot sound; recorded clips from earlier are ignored.
