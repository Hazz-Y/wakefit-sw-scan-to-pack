import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import './index.css';
import { api, check, live, post, type Row } from './lib/api';
import { LiveMap } from './pages/LiveMap';
import { Login } from './pages/Login';
import { Machines } from './pages/Machines';
import { OrderDetail, Orders } from './pages/Orders';
import { Station } from './pages/Station';
import { SwLabels } from './pages/SwLabels';
import { SwPacking } from './pages/SwPacking';
import { Track } from './pages/Track';

const signOut = () => post('/logout').catch(() => undefined).then(() => { live.dispatchEvent(new Event('signed-out')); });
const Out = () => <button type="button" onClick={signOut} className="ml-auto flex h-10 items-center gap-2 rounded-lg px-3 font-semibold text-muted hover:bg-lavender"><LogOut size={18} />Sign out</button>;
const Bar = ({ children }: { children: React.ReactNode }) => <header className="no-print flex min-h-16 flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-white px-6 py-2"><img src="/brand/wakefit-logo.png" alt="Wakefit" className="h-8" />{children}</header>;

function Admin({ me }: { me: Row }) {
  const link = ({ isActive }: { isActive: boolean }) => `flex h-10 items-center gap-2 rounded-lg px-4 text-base font-semibold whitespace-nowrap ${isActive ? 'bg-dusk text-white' : 'text-ink hover:bg-lavender'}`;
  if (useLocation().pathname.startsWith('/m/')) return <Routes><Route path="/m/:id" element={<Portal me={me} />} /></Routes>;
  return (
    <>
      <Bar><nav className="flex flex-wrap gap-1"><NavLink to="/" end className={link}>Live Map</NavLink><NavLink to="/orders" className={link}>Orders</NavLink><NavLink to="/track" className={link}>Track</NavLink><NavLink to="/machines" className={link}>Machines</NavLink><NavLink to="/sw" className={link}>Batch Packing</NavLink></nav><Out /></Bar>
      <main className="mx-auto max-w-[1800px] p-4">
        <Routes><Route path="/" element={<LiveMap />} /><Route path="/orders" element={<Orders />} /><Route path="/orders/:id" element={<OrderDetail />} /><Route path="/track" element={<Track />} /><Route path="/machines" element={<Machines />} /><Route path="/sw" element={<SwPacking />} /><Route path="/sw/labels" element={<SwLabels />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes>
      </main>
    </>);
}
/** The screen of one machine. A machine login always sees its own; the admin can open any of them. */
function Portal({ me }: { me: Row }) {
  const { id } = useParams(); const area = me.area === 'ADMIN' ? id! : me.area; const s = me.stations.find((x: Row) => x.id === area); if (!s) return <Navigate to="/machines" replace />;
  return <><Bar><h1 className="text-2xl font-bold">{s.name}</h1>{me.area === 'ADMIN' ? <span className="ml-auto text-muted">Opened by the master admin. <NavLink to="/" className="font-semibold text-dusk underline">Back to Live Map</NavLink></span> : <Out />}</Bar><main className="mx-auto max-w-[1700px] p-5 print:max-w-none"><Station key={area} id={area} admin={me.area === 'ADMIN'} /></main></>;
}
function App() {
  const [me, setMe] = useState<Row | null>(null); const [error, setError] = useState('');
  const load = useCallback(() => { api('GET', '/me').then((m) => { setMe(m); setError(''); if (m.area) void check(); }, (e) => setError(e.message)); }, []);
  useEffect(() => { load(); live.addEventListener('signed-out', load); return () => live.removeEventListener('signed-out', load); }, [load]);
  if (!me) return error ? <p role="alert" className="p-8 text-lg">{error} <button type="button" className="font-semibold text-dusk underline" onClick={load}>Try again</button></p> : null;
  if (!me.area) return <Login me={me} onIn={load} />;
  return me.area === 'ADMIN' ? <Admin me={me} /> : <Portal me={me} />;
}
createRoot(document.getElementById('root')!).render(<BrowserRouter><App /></BrowserRouter>);
