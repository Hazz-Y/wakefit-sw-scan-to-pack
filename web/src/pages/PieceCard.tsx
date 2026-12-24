import { useState } from 'react';
import { Check, Printer, Trash2 } from 'lucide-react';
import { clock, post, printPage, since, useApi, when, type Row } from '../lib/api';
import { Both } from '../Pictures';
import { Button, Demo, Problem } from '../ui';
import { Label } from './Station';

/** One piece: where it is, what was done, what comes next, and every scan. */
export function PieceCard({ id }: { id: number }) {
  const { data: p, error } = useApi<Row>(`/pieces/${id}`); const [label, setLabel] = useState<Row | null>(null); const [ask, setAsk] = useState(false); const [note, setNote] = useState('');
  if (!p) return error ? <Problem>{error}</Problem> : <p className="text-muted">Loading</p>;
  const raw = p.step === 0 && p.state === 'WAIT'; const act = async (fn: () => Promise<any>) => { try { setNote(''); await fn(); } catch (e) { setNote((e as Error).message); } };
  return (
    <div data-testid="piece" className="space-y-4">
      <Both t={p as { sku: string; code: string; name: string }} />
      <div><h3 className="text-lg leading-tight font-bold">{p.name}</h3><p className="text-muted">{p.code} · piece {p.nr} of {p.total} · {p.no} {!!p.demo && <Demo />}</p><p className="text-[13px] text-muted">{p.sku} · <span className="nums">{p.size}</span></p></div>
      <p className={`rounded-lg px-3 py-2 text-base font-bold ${p.state === 'DONE' ? 'bg-ok text-white' : 'bg-[#e3eefa] text-busy'}`}>{p.state === 'DONE' ? 'At the packing line' : p.state === 'WORK' ? `On ${p.hereName}` : raw ? `Raw wood, to be made on ${p.hereName}` : `Between ${p.from} and ${p.hereName}`}{p.state !== 'DONE' && <span className="font-medium"> · {since(p.since)}</span>}</p>
      <ol>{p.route.map((r: Row, i: number) => (
        <li key={i} className="flex gap-3"><span className="flex flex-col items-center"><span className={`nums flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-[13px] font-bold ${r.state === 'DONE' ? 'border-ok bg-ok text-white' : r.state === 'NEXT' ? 'border-line text-muted' : 'border-busy bg-busy text-white'}`}>{r.state === 'DONE' ? <Check size={16} strokeWidth={3} /> : i + 1}</span>{i < p.route.length - 1 && <span className={`min-h-2 w-0.5 flex-1 ${r.state === 'DONE' ? 'bg-ok' : 'bg-line'}`} />}</span>
          <span className="pb-2.5"><b className={r.state === 'NEXT' ? 'text-muted' : ''}>{r.name}</b>{r.work && <span className="text-muted"> · {r.work}</span>}</span></li>))}</ol>
      {p.state !== 'DONE' && !raw && <div className="no-print flex flex-wrap gap-2"><Button onClick={() => act(async () => setLabel(await post(`/pieces/${id}/reprint`)))}><Printer size={16} />Label again</Button><Button className="text-bad" onClick={() => setAsk(true)}><Trash2 size={16} />Lost or damaged</Button></div>}
      {ask && <div className="space-y-2 rounded-lg border-2 border-bad p-3"><p>Its labels stop working and a new piece is made.</p><div className="flex flex-wrap gap-2">{(['lost', 'damaged'] as const).map((why) => <Button key={why} kind="bad" onClick={() => act(async () => { await post(`/pieces/${id}/remake`, { why }); setAsk(false); setLabel(null); })}>It is {why}</Button>)}<Button onClick={() => setAsk(false)}>Cancel</Button></div></div>}
      {note && <Problem>{note}</Problem>}
      {label && <div className="space-y-2"><Label l={label} /><Button kind="primary" onClick={printPage}><Printer size={16} />Print</Button></div>}
      <div><h4 className="mb-1 font-bold">Every scan</h4>{p.log.length === 0 ? <p className="text-muted">Not started yet.</p> : <ul>{[...p.log].reverse().map((l: Row) => <li key={l.id} className="border-t border-line py-1.5 text-[13px]"><span className="flex justify-between gap-2"><b className={l.ok ? '' : 'text-bad'}>{l.name}</b><span className="nums text-muted" title={when(l.at)}>{clock(l.at)}</span></span>{l.text}{l.fix && <span className="block"><b>Solution:</b> {l.fix}</span>}</li>)}</ul>}</div>
    </div>);
}
