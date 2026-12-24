import { useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { post, useApi, type Row } from '../lib/api';
import { photo } from '../map/PhotoCard';
import { Button, Modal, Panel, Problem } from '../ui';

/** Who can sign in where. Only the master admin sees this page. */
export function Machines() {
  const { data, error } = useApi<Row[]>('/machines'); const [ask, setAsk] = useState<Row | null>(null); const [mine, setMine] = useState(false);
  if (!data) return error ? <Problem>{error}</Problem> : <p className="text-muted">Loading</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4"><h1 className="text-xl font-bold">Machines and their PINs</h1><Button className="ml-auto" onClick={() => setMine(true)}>Change my admin PIN</Button></div>
      <p className="max-w-3xl text-base">Give each machine area its own PIN. On their computer they choose the machine, type the PIN, and see only that machine. You can open every screen from here.</p>
      <Panel title="18 areas"><div className="overflow-x-auto"><table className="w-full text-left"><thead className="text-[13px] text-muted"><tr>{['Machine', 'Code in the cutlist', 'PIN', '', 'Now', ''].map((h, i) => <th key={i} className="px-4 py-2 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
        <tbody>{data.map((m) => <tr key={m.id} data-machine={m.id} className="border-t border-line"><td className="px-4 py-1.5 text-base font-semibold whitespace-nowrap"><span className="flex items-center gap-3"><img src={photo(m.id)} alt="" loading="lazy" className="h-11 w-16 rounded-md bg-lavender object-cover" />{m.name}</span></td><td className="px-4">{m.codes || 'last step of every piece'}</td><td className="nums px-4 text-lg font-bold tracking-wider" data-testid="pin">{m.pin}</td><td className="px-4 py-1.5"><Button onClick={() => setAsk(m)}><RefreshCw size={15} />New PIN</Button></td><td className="nums px-4 whitespace-nowrap">{m.working} working, {m.coming} waiting</td><td className="px-4 text-right"><a href={`/m/${m.id}`} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-4 font-semibold whitespace-nowrap hover:bg-lavender"><ExternalLink size={16} />Open screen</a></td></tr>)}</tbody></table></div></Panel>
      {ask && <Modal title={`New PIN for ${ask.name}?`} onClose={() => setAsk(null)} footer={<><Button onClick={() => setAsk(null)}>Cancel</Button><Button kind="primary" onClick={() => { void post(`/machines/${ask.id}/pin`); setAsk(null); }}>Make a new PIN</Button></>}><p className="text-base">The old PIN stops working, and this machine has to sign in again.</p></Modal>}
      {mine && <MyPin onClose={() => setMine(false)} />}
    </div>);
}
function MyPin({ onClose }: { onClose: () => void }) {
  const [old, setOld] = useState(''); const [pin, setPin] = useState(''); const [problem, setProblem] = useState('');
  const save = async () => { try { await post('/admin-pin', { old, pin }); onClose(); } catch (e) { setProblem((e as Error).message); } }; const field = 'mt-1 h-11 w-full rounded-lg border border-line px-3 text-lg';
  return <Modal title="Change my admin PIN" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={!old || !pin} onClick={save}>Save</Button></>}><div className="space-y-4"><label className="block font-semibold">PIN now<input type="password" inputMode="numeric" autoComplete="current-password" value={old} onChange={(e) => setOld(e.target.value)} className={field} /></label><label className="block font-semibold">New PIN (4 to 12 digits)<input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={(e) => setPin(e.target.value)} className={field} /></label>{problem && <Problem>{problem}</Problem>}</div></Modal>;
}
