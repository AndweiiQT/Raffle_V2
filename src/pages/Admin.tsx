import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, musicUrl, SONG_PATH, BGM_PATH, STING_PATH, type Prize } from '../lib/supabase';
import { cleanName } from '../lib/names';
import { useAttendees, useDraws } from '../hooks/useAttendees';
import SelfieStep from '../components/SelfieStep';

const NAME_TAKEN = 'That name is already checked in. Add a middle name or initial.'; // database error 23505

type Tab = 'attendees' | 'prizes' | 'music' | 'draws';

export default function Admin() {
  const [tab, setTab] = useState<Tab>('attendees');
  return (
    <div className="page admin">
      <div className="row" style={{ width: '100%', maxWidth: 1100, justifyContent: 'space-between' }}>
        <div className="chrome" style={{ fontSize: 36 }}>BACKSTAGE</div>
        <nav className="top">
          <Link to="/wall">Wall</Link>
          <Link to="/raffle">Raffle</Link>
          <a href="#" onClick={(e) => { e.preventDefault(); supabase.auth.signOut(); }}>Log out</a>
        </nav>
      </div>
      <div className="tabs">
        {(['attendees', 'prizes', 'music', 'draws'] as Tab[]).map((t) => (
          <button key={t} className={`btn ghost ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      <div className="card wide">
        {tab === 'attendees' && <Attendees />}
        {tab === 'prizes' && <Prizes />}
        {tab === 'music' && <Music />}
        {tab === 'draws' && <Draws />}
      </div>
    </div>
  );
}

function Attendees() {
  const { attendees, refresh } = useAttendees();
  const [name, setName] = useState('');
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  // Who already has a selfie (needed for the raffle), and the person whose camera is open.
  const [hasFace, setHasFace] = useState<Set<string>>(new Set());
  const [cam, setCam] = useState<{ id: string; name: string; folder: string } | null>(null);

  async function loadFaces() {
    const { data } = await supabase.from('attendee_media').select('attendee_id, face_path').not('face_path', 'is', null).range(0, 4999);
    setHasFace(new Set((data ?? []).map((m) => m.attendee_id as string)));
  }
  useEffect(() => { loadFaces(); }, [attendees.length]);

  /** Opens the camera for one attendee (creates their upload folder first). Works for new walk-ins and for anyone still missing a photo. */
  async function openCamera(id: string, who: string) {
    const { error: e1 } = await supabase.from('attendee_media').upsert({ attendee_id: id }, { onConflict: 'attendee_id', ignoreDuplicates: true });
    if (e1) { alert(e1.message); return; }
    const { data, error } = await supabase.from('attendee_media').select('folder').eq('attendee_id', id).single();
    if (error || !data) { alert(error?.message ?? 'Could not start the camera.'); return; }
    setCam({ id, name: who, folder: data.folder as string });
  }

  async function add() {
    setErr('');
    const full = cleanName(name);
    if (!full) return;
    const { data, error } = await supabase.from('attendees').insert({ full_name: full }).select('id').single();
    if (error) return setErr(error.code === '23505' ? NAME_TAKEN : error.message);
    setName(''); refresh();
    if (data) openCamera(data.id as string, full); // straight to the camera so they can join the raffle
  }
  async function rename(id: string, current: string) {
    const v = prompt('Edit name', current);
    const full = cleanName(v ?? '');
    if (!full || full === current) return;
    const { error } = await supabase.from('attendees').update({ full_name: full }).eq('id', id);
    if (error) alert(error.code === '23505' ? NAME_TAKEN : error.message); else refresh();
  }
  async function remove(id: string, n: string) {
    if (!confirm(`Remove ${n}? This also removes any raffle win they have.`)) return;
    const { error } = await supabase.from('attendees').delete().eq('id', id);
    if (error) alert(error.message); else refresh();
  }
  async function removeSelected() {
    const ids = attendees.filter((a) => sel.has(a.id)).map((a) => a.id);
    if (!ids.length) return;
    if (!confirm(`Remove ${ids.length} attendee${ids.length === 1 ? '' : 's'}? This also removes any raffle wins they have. This cannot be undone.`)) return;
    for (let i = 0; i < ids.length; i += 100) {
      const { error } = await supabase.from('attendees').delete().in('id', ids.slice(i, i + 100));
      if (error) { alert(error.message); refresh(); return; }
    }
    setSel(new Set());
    refresh();
  }
  function exportCsv() {
    // Guests type their own names, so a leading = + - @ is escaped or Excel would run it as a formula.
    const esc = (s: string) => `"${s.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [['Name', 'Checked in at'], ...attendees.map((a) => [a.full_name, new Date(a.checked_in_at).toLocaleString()])];
    const blob = new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'attendance.csv';
    a.click();
  }

  const shown = attendees.filter((a) => a.full_name.toLowerCase().includes(q.toLowerCase()));
  const noPhoto = attendees.filter((a) => !hasFace.has(a.id)).length;
  const pickedCount = attendees.filter((a) => sel.has(a.id)).length;
  const allShown = shown.length > 0 && shown.every((a) => sel.has(a.id));
  const toggleAll = () => setSel((cur) => {
    const next = new Set(cur);
    if (allShown) shown.forEach((a) => next.delete(a.id)); else shown.forEach((a) => next.add(a.id));
    return next;
  });
  const toggleOne = (id: string) => setSel((cur) => { const next = new Set(cur); if (!next.delete(id)) next.add(id); return next; });
  if (cam) return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 50, overflow: 'auto', background: 'var(--night)' }}>
      <SelfieStep
        folder={cam.folder}
        title={`Photo for ${cam.name}`}
        cancelLabel="Skip for now"
        onCancel={async () => { await supabase.rpc('announce_arrival', { p_folder: cam.folder }); setCam(null); refresh(); loadFaces(); }} // still shown on the wall, but not in the raffle
        onDone={() => { setCam(null); refresh(); loadFaces(); }}
      />
    </div>
  );
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h2 className="section" style={{ margin: 0 }}>{attendees.length} checked in</h2>
          {noPhoto > 0 && <div style={{ fontSize: 14, color: 'var(--gold)' }}>{noPhoto} without a selfie: not in the raffle until a photo is added</div>}
        </div>
        <div className="row">
          {pickedCount > 0 && <button className="btn danger small" onClick={removeSelected}>Delete selected ({pickedCount})</button>}
          <button className="btn small" onClick={exportCsv}>Export CSV</button>
        </div>
      </div>
      <label>Add guest (for walk-ins and people sharing a phone; opens the camera next, so they can join the raffle)</label>
      <div className="row">
        <input placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn small" onClick={add}>Add + photo</button>
      </div>
      {err && <div className="error">{err}</div>}
      <label>Search</label>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by name" />
      <div className="tbl"><table className="wide-tbl" style={{ marginTop: 12 }}>
        <thead><tr><th style={{ width: 36 }}><input type="checkbox" className="pick" checked={allShown} onChange={toggleAll} title={allShown ? 'Unselect all' : 'Select all' + (q ? ' matching the filter' : '')} aria-label="Select all" /></th><th>Name</th><th>Selfie</th><th>Time</th><th /></tr></thead>
        <tbody>
          {shown.map((a) => (
            <tr key={a.id}>
              <td><input type="checkbox" className="pick" checked={sel.has(a.id)} onChange={() => toggleOne(a.id)} aria-label={`Select ${a.full_name}`} /></td>
              <td>{a.full_name}</td>
              <td>{hasFace.has(a.id) ? <span title={a.raffle_eligible ? 'In the raffle' : 'Not in the raffle'}>✓{!a.raffle_eligible && <span className="muted"> not in raffle</span>}</span> : <span className="muted">none</span>}</td>
              <td className="muted">{new Date(a.checked_in_at).toLocaleTimeString()}</td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                <button className="btn ghost small" onClick={() => openCamera(a.id, a.full_name)}>{hasFace.has(a.id) ? 'Retake' : 'Add photo'}</button>{' '}
                <button className="btn ghost small" onClick={() => rename(a.id, a.full_name)}>Edit</button>{' '}
                <button className="btn danger small" onClick={() => remove(a.id, a.full_name)}>Remove</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </>
  );
}

function Prizes() {
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [name, setName] = useState('');
  const load = () => supabase.from('prizes').select('*').order('sort_order').then(({ data }) => setPrizes(data ?? []));
  useEffect(() => { load(); }, []);

  async function add() {
    if (!name.trim()) return;
    const sort_order = (prizes.at(-1)?.sort_order ?? 0) + 1;
    const { error } = await supabase.from('prizes').insert({ name: name.trim(), sort_order });
    if (error) alert(error.message); else { setName(''); load(); }
  }
  async function move(i: number, d: -1 | 1) {
    const a = prizes[i], b = prizes[i + d];
    if (!b) return;
    await Promise.all([
      supabase.from('prizes').update({ sort_order: b.sort_order }).eq('id', a.id),
      supabase.from('prizes').update({ sort_order: a.sort_order }).eq('id', b.id),
    ]);
    load();
  }
  async function remove(p: Prize) {
    if (!confirm(`Delete prize "${p.name}"?`)) return;
    const { error } = await supabase.from('prizes').delete().eq('id', p.id);
    if (error) alert(error.message); else load();
  }

  return (
    <>
      <h2 className="section" style={{ marginTop: 0 }}>Prizes (draw order)</h2>
      <p className="muted">Tip: list small prizes first and save the grand prize for the finale.</p>
      <div className="row">
        <input placeholder="e.g. Grand Prize: 65&quot; TV" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="btn small" onClick={add}>Add prize</button>
      </div>
      <div className="tbl"><table style={{ marginTop: 12 }}>
        <tbody>
          {prizes.map((p, i) => (
            <tr key={p.id}>
              <td style={{ width: 40 }} className="muted">{i + 1}</td>
              <td>{p.name}</td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                <button className="btn ghost small" onClick={() => move(i, -1)}>↑</button>{' '}
                <button className="btn ghost small" onClick={() => move(i, 1)}>↓</button>{' '}
                <button className="btn danger small" onClick={() => remove(p)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </>
  );
}

function Music() {
  return (
    <>
      <SoundSlot title="Raffle song" path={SONG_PATH} help="The track (MP3) that plays during the battle. Use a track you have the rights to play at the event." />
      <SoundSlot title="Wall background music" path={BGM_PATH} help="Loops quietly on the guest-list wall and dips whenever someone arrives. The wall asks for one click when it opens, because browsers block sound until then. Press M on the wall to mute." />
      <SoundSlot title="Arrival sound" path={STING_PATH} help="A short clip that plays when a guest's arrival appears on the wall. Leave it empty to use the built-in guitar chord and crowd cheer. Press T on the wall to rehearse an arrival." />
    </>
  );
}

function SoundSlot({ title, path, help }: { title: string; path: string; help: string }) {
  const [status, setStatus] = useState('');
  const [v, setV] = useState(Date.now());
  const [missing, setMissing] = useState(false);
  async function upload(file: File) {
    setStatus('Uploading…');
    const { error } = await supabase.storage.from('music').upload(path, file, { upsert: true, contentType: file.type || 'audio/mpeg' });
    setStatus(error ? 'Upload failed: ' + error.message : 'Uploaded.');
    if (!error) setMissing(false);
    setV(Date.now());
  }
  async function remove() {
    if (!confirm(`Remove the ${title.toLowerCase()}?`)) return;
    const { error } = await supabase.storage.from('music').remove([path]);
    if (error) return setStatus('Could not remove: ' + error.message);
    setStatus('Removed.');
    setMissing(true);
  }
  return (
    <div style={{ marginBottom: 32 }}>
      <h2 className="section" style={{ marginTop: 0 }}>{title}</h2>
      <p className="muted">{help}</p>
      <input type="file" accept="audio/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
      <p>{status}</p>
      {missing ? <p className="muted">Nothing uploaded yet.</p> : (
        <div className="row">
          <audio controls src={`${musicUrl(path)}?v=${v}`} style={{ flex: 1 }} onError={() => setMissing(true)} />
          <button className="btn danger small" onClick={remove}>Remove</button>
        </div>
      )}
    </div>
  );
}

function Draws() {
  const { draws, refresh } = useDraws();
  const { attendees } = useAttendees();
  const [prizes, setPrizes] = useState<Prize[]>([]);
  useEffect(() => { supabase.from('prizes').select('*').then(({ data }) => setPrizes(data ?? [])); }, []);
  const nameOf = (id: string) => attendees.find((a) => a.id === id)?.full_name ?? '(removed)';
  const prizeOf = (id: string | null) => (id ? prizes.find((p) => p.id === id)?.name ?? '(deleted prize)' : 'Bonus round');

  async function undo(id: string) {
    if (!confirm('Void this draw? The winner goes back into the pool and the prize can be drawn again.')) return;
    const { error } = await supabase.from('draws').delete().eq('id', id);
    if (error) alert(error.message); else refresh();
  }
  return (
    <>
      <h2 className="section" style={{ marginTop: 0 }}>Winners</h2>
      <div className="tbl"><table>
        <thead><tr><th>Prize</th><th>Winner</th><th>Time</th><th>Seed</th><th /></tr></thead>
        <tbody>
          {draws.map((d) => (
            <tr key={d.id}>
              <td>{prizeOf(d.prize_id)}</td>
              <td style={{ fontWeight: 800 }}>{nameOf(d.winner_id)}</td>
              <td className="muted">{new Date(d.created_at).toLocaleTimeString()}</td>
              <td className="muted">{d.seed}</td>
              <td style={{ textAlign: 'right' }}><button className="btn danger small" onClick={() => undo(d.id)}>Void</button></td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </>
  );
}
