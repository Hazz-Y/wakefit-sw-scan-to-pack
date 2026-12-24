import { useState, type FormEvent } from 'react';
import { ONLINE, post, type Row } from '../lib/api';
import { Button, Problem } from '../ui';

/** First open: choose the master admin PIN. Later: choose who you are and type the PIN. */
export function Login({ me, onIn }: { me: Row; onIn: () => void }) {
  const [area, setArea] = useState(() => localStorage.getItem('area') ?? 'ADMIN'); const [pin, setPin] = useState(''); const [again, setAgain] = useState(''); const [problem, setProblem] = useState(''); const [busy, setBusy] = useState(false);
  const go = async (e: FormEvent) => {
    e.preventDefault(); if (me.setup && pin !== again) { setProblem('The two PINs are not the same. Type them again.'); setPin(''); setAgain(''); return; }
    setBusy(true); setProblem(''); try { if (me.setup) await post('/setup', { pin }); else { await post('/login', { area, pin }); localStorage.setItem('area', area); } onIn(); } catch (x) { setProblem((x as Error).message); setPin(''); setAgain(''); } finally { setBusy(false); }
  };
  const field = 'mt-1.5 h-12 w-full rounded-lg border border-line bg-white px-3 text-lg';
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={go} className="w-full max-w-sm space-y-5 rounded-xl border border-line bg-white p-7">
        <img src="/brand/wakefit-logo.png" alt="Wakefit" className="h-9" />
        <div><h1 className="text-2xl font-bold">{me.setup ? 'Welcome' : 'SW Shop Floor'}</h1><p className="mt-1 text-base text-muted">{me.setup ? 'Choose a PIN for the master admin. You need it each time you sign in.' : 'Choose your machine and type its PIN.'}</p></div>
        {!me.setup && <label className="block font-semibold">Who are you?<select value={area} onChange={(e) => setArea(e.target.value)} className={field}><option value="ADMIN">Master Admin</option>{me.stations.map((s: Row) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
        <label className="block font-semibold">PIN{me.setup && ' (4 to 12 digits)'}<input autoFocus type="password" inputMode="numeric" autoComplete={me.setup ? 'new-password' : 'current-password'} value={pin} onChange={(e) => setPin(e.target.value)} className={field} /></label>
        {me.setup && <label className="block font-semibold">The same PIN again<input type="password" inputMode="numeric" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className={field} /></label>}
        {problem && <Problem>{problem}</Problem>}
        <Button type="submit" kind="primary" big className="w-full" disabled={busy || !pin}>{me.setup ? 'Save and open' : 'Sign in'}</Button>
        {ONLINE && <p className="text-muted">Online version: orders and scans are kept in this browser only. Other computers do not see them.</p>}
      </form>
    </main>);
}
