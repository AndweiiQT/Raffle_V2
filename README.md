# Event Check-in and Battle Royale Raffle

React + Vite + Supabase.

| Route | Screen |
|---|---|
| `/checkin` | Guest check-in on their phone. This is where the QR code points. |
| `/wall` | Projector page showing the live lineup, the counter, and the QR code. |
| `/raffle` | Projector page for the battle royale raffle. Admin login required. |
| `/admin` | Attendees (including adding guests by hand), prizes, music, and winners. Admin login required. |
| `/demo?n=100` | Offline rehearsal with fake names. No database needed. |

## Setup
1. Set the event name, date, venue and colours in `src/config/event.ts`. It is the only file to edit for branding.
2. Prepare the database. Nothing runs automatically: paste each file into the Supabase **SQL Editor** yourself.
   - **Reusing a project that ran an earlier event:** export its data first, including the photos in Storage. Run `supabase/reset_existing_project.sql` (it permanently deletes the old event tables), then `supabase/schema.sql`. The reset ends by listing anything it left in the project; "no rows" means it is clean.
   - **Brand-new project:** run only `supabase/schema.sql`.
   - **Old files:** SQL does not remove files. In **Storage → selfies**, select every folder and delete it. In **Storage → music**, delete or replace `raffle-song.mp3`, `wall-bgm.mp3` and `arrival-sting.mp3` if you want different audio. Keep the two buckets themselves.
3. In **Authentication → Users**, keep exactly one admin user (email and password), or add one. Every user listed there is a full admin. In **Authentication → Providers → Email**, turn off "Allow new users to sign up".
4. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Project Settings → API). Use the anon/public or publishable key only; never put a `service_role` or secret key in a `VITE_` variable or browser app.
5. Run `npm install`, then `npm run dev`. Check-in and the camera need HTTPS (or `localhost`), so test phones on the deployed site.
6. Deploy: push to Vercel or Netlify and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` there. They are built into the site, so redeploy after changing them. Never add `SUPABASE_SERVICE_ROLE_KEY` to the host. SPA rewrites are already set up in `vercel.json` and `public/_redirects`.

## Party night
1. Before doors open, add prizes in `/admin` in draw order and upload the audio under **Music**: the raffle song, the wall background music and (optionally) an arrival sound. Open `/wall`, click once to start the sound, press `T` to rehearse an arrival and `M` to mute.
2. At the door, show `/wall` on a screen or print its QR code. Each phone can register one guest. For people sharing a phone, log in to `/admin` and use **Add guest**.
3. Raffle time: open `/raffle` on the projector laptop (log in, then press F11). Pick a prize and press **START THE SHOW**.

## How the raffle stays fair
The database picks the winner (`draw_winner()` in `schema.sql`) with its cryptographic random generator, from everyone who has a selfie, is marked `raffle_eligible` and hasn't won yet. It is saved to the `draws` table **before** the animation starts, and nobody can write to `draws` any other way, not even the admin. The battle is a deterministic simulation built from a saved seed, and the chosen ship can't drop below 1 HP. Everything else in the fight plays out naturally. Unique indexes stop anyone from winning twice and stop a prize from being drawn twice. Voiding a draw in `/admin` puts the winner back into the pool.

## Testing with load
Add `SUPABASE_SERVICE_ROLE_KEY` to `.env` and run `npm run seed -- 120`. To clean up afterwards, run `delete from attendees where full_name ~ ' #[0-9]+$';`.
