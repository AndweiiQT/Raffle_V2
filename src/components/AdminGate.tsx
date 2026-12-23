import { useEffect, useState, type ReactNode, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { StageBg, Marquee } from './Stage';

/** Renders children only for the logged-in admin (Supabase email/password). */
export default function AdminGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  async function login(e: FormEvent) {
    e.preventDefault();
    setErr('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setErr(error.message);
  }

  if (session === undefined) return null;
  if (!session)
    return (
      <div className="page" style={{ justifyContent: 'center' }}>
        <StageBg crowd={false} /><div className="chrome" style={{ fontSize: 40 }}>BACKSTAGE</div><div className="kicker">Crew only</div>
        <Marquee style={{ width: "100%", maxWidth: 420 }}><form onSubmit={login}>
          <label>Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <label>Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button className="btn block">Let me in</button>
          {err && <div className="error">{err}</div>}
        </form></Marquee>
      </div>
    );
  return <>{children}</>;
}
