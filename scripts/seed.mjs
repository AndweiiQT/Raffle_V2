// Dev only: inserts fake attendees. Usage: npm run seed -- 120
// Needs VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env. Never ship the service key to the browser.
import { createClient } from '@supabase/supabase-js';
const n = Number(process.argv[2] ?? 120);
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const first = ['Ziggy', 'Freddie', 'Marc', 'Suzi', 'Alice', 'Brian', 'Joan', 'Gary', 'Noddy', 'Iggy', 'Debbie', 'Mick', 'Bonnie', 'Lou', 'Stevie'];
const last = ['Stardust', 'Bolan', 'Quatro', 'Jett', 'Glitter', 'Mercury', 'Holder', 'Pop', 'Ronson', 'Reed', 'Sparks', 'Nova', 'Vega', 'Blaze'];
const rows = Array.from({ length: n }, (_, i) => ({ full_name: `${first[i % first.length]} ${last[(i * 7) % last.length]} #${i + 1}` }));
const { error } = await sb.from('attendees').insert(rows);
console.log(error ? error.message : `Inserted ${n} fake attendees. Remove with: delete from attendees where full_name ~ ' #[0-9]+$';`);
