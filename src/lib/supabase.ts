import { createClient } from '@supabase/supabase-js';

// Accept a pasted ".../rest/v1/" API URL too: keep only the project origin.
const rawUrl = ((import.meta.env.VITE_SUPABASE_URL as string) ?? '').trim();
const url = rawUrl.replace(/^(https?:\/\/[^/]+).*$/, '$1');
const key = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string) ?? '').trim();

function isSecretKey(value: string) {
  if (value.startsWith('sb_secret_')) return true;
  const encodedPayload = value.split('.')[1];
  if (!encodedPayload) return false;
  try {
    const base64 = encodedPayload.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')));
    return payload.role === 'service_role';
  } catch {
    return false;
  }
}

export const configError: string | null =
  !url || !key
    ? 'VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must both be set in .env'
    : isSecretKey(key)
      ? 'A Supabase secret or service_role key cannot be used in the browser. Use the anon/public or publishable key instead.'
    : /YOUR-PROJECT/i.test(url) || /^your-anon-key$/i.test(key)
      ? 'Replace the example Supabase URL and anon key in .env with values from the same project'
    : !/^https?:\/\//.test(url)
      ? `VITE_SUPABASE_URL must be your Project URL (https://xxxx.supabase.co), but it is "${url.slice(0, 14)}…"`
      : null;

export const supabase = createClient(configError ? 'http://localhost' : url, configError ? 'missing' : key);

export const SONG_PATH = 'raffle-song.mp3';
export const songUrl = () => supabase.storage.from('music').getPublicUrl(SONG_PATH).data.publicUrl;

export const BGM_PATH = 'wall-bgm.mp3';
export const STING_PATH = 'arrival-sting.mp3';
export const musicUrl = (path: string) => supabase.storage.from('music').getPublicUrl(path).data.publicUrl;

export type Attendee = { id: string; full_name: string; raffle_eligible: boolean; checked_in_at: string; announced_at?: string | null };
export type Prize = { id: string; name: string; sort_order: number };
export type Draw = { id: string; prize_id: string | null; winner_id: string; seed: number; created_at: string };
