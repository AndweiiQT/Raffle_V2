import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase, type Attendee, type Draw } from '../lib/supabase';

/** Attendees list kept live via Supabase Realtime. */
type Hooks = { onInsert?: (a: Attendee) => void; onAnnounce?: (a: Attendee) => void };
export function useAttendees(hooks?: Hooks) {
  const cb = useRef(hooks);
  cb.current = hooks;
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const { data } = await supabase.from('attendees').select('*').order('checked_in_at', { ascending: true });
    setAttendees(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
    const ch = supabase
      .channel('attendees-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendees' }, (p) => {
        setAttendees((cur) => {
          if (p.eventType === 'INSERT') {
            const a = p.new as Attendee;
            if (cur.some((x) => x.id === a.id)) return cur;
            queueMicrotask(() => cb.current?.onInsert?.(a));
            return [...cur, a];
          }
          if (p.eventType === 'DELETE') return cur.filter((x) => x.id !== (p.old as Attendee).id);
          if (p.eventType === 'UPDATE') {
            const n = p.new as Attendee;
            const was = cur.find((x) => x.id === n.id);
            if (was && !was.announced_at && n.announced_at) queueMicrotask(() => cb.current?.onAnnounce?.(n));
          }
          if (p.eventType === 'UPDATE') return cur.map((x) => (x.id === (p.new as Attendee).id ? (p.new as Attendee) : x));
          return cur;
        });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [refresh]);

  return { attendees, loading, refresh };
}

export function useDraws() {
  const [draws, setDraws] = useState<Draw[]>([]);
  const refresh = useCallback(async () => {
    const { data } = await supabase.from('draws').select('*').order('created_at');
    setDraws(data ?? []);
  }, []);
  useEffect(() => {
    refresh();
    const ch = supabase
      .channel('draws-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'draws' }, () => refresh())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [refresh]);
  return { draws, refresh };
}
