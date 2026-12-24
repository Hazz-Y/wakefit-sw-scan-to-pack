import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { since, useApi, when, type Row } from '../lib/api';
import { Thumb } from '../Pictures';
import { ScanField } from '../scanner/ScanField';
import { Demo, Empty, Modal, Panel, Problem } from '../ui';
import { PieceCard } from './PieceCard';

const place = (p: Row) => (p.state === 'DONE' ? 'At the packing line' : p.state === 'WORK' ? `On ${p.hereName}` : p.step ? `${p.from} → ${p.hereName}` : `To make on ${p.hereName}`);
/** Find any piece, see what is stuck, and where pieces get lost. */
export function Track() {
  const [q, setQ] = useSearchParams(); const text = q.get('text') ?? '', part = q.get('part'), station = q.get('station'); const { data, error } = useApi<Row[]>(`/pieces?${q}`); const { data: loss } = useApi<Row[]>('/losses'); const [open, setOpen] = useState<number | null>(null);
  const by = new Map<string, number>(); for (const l of loss ?? []) by.set(l.name, (by.get(l.name) ?? 0) + 1); const worst = [...by].sort((a, b) => b[1] - a[1]);
  const title = text ? `Found for "${text.length > 40 ? `${text.slice(0, 40)}...` : text}"` : part ? `Pieces of ${data?.[0]?.name ?? 'this part'}${station ? ', at this machine' : ''}` : 'On the floor now, longest waiting first';
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <h1 className="sr-only">Track</h1>
      <div className="min-w-0 space-y-5">
        <div className="max-w-xl"><ScanField label="Scan any label, or type an order, component or product" onScan={async (code) => { setQ({ text: code }); }} /></div>
        <Panel title={title} note={(text || part) && <button type="button" onClick={() => setQ({})} className="font-semibold text-dusk underline">Show all on the floor</button>}>
          {!data ? (error ? <Problem>{error}</Problem> : <Empty>Loading</Empty>) : data.length === 0 ? <Empty>{text ? 'Nothing found. Scan the newest label, or type the order number.' : 'No pieces here.'}</Empty> : <div className="overflow-x-auto"><table className="w-full text-left"><thead className="text-[13px] text-muted"><tr>{['Component', 'Piece', 'Order', 'Where', 'Step', 'Not moved for'].map((h) => <th key={h} className="px-4 py-2 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>{data.map((p) => { const late = p.state !== 'DONE' && (p.step > 0 || p.state === 'WORK') && Date.now() - Date.parse(p.since) > 30 * 60_000; return <tr key={p.id} data-row={p.id} onClick={() => setOpen(p.id)} className="cursor-pointer border-t border-line hover:bg-lavender"><td className="px-4 py-1.5"><span className="flex items-center gap-3"><Thumb t={{ sku: p.sku, code: p.code, name: p.name, size: p.size }} /><span><button type="button" data-open className="text-left font-semibold text-dusk underline-offset-2 hover:underline">{p.name}</button><span className="block text-[13px] text-muted">{p.code}</span></span></span></td><td className="nums px-4 whitespace-nowrap">{p.nr} / {p.total}</td><td className="px-4 whitespace-nowrap">{p.no} {!!p.demo && <Demo />}</td><td className={`px-4 font-semibold whitespace-nowrap ${p.state === 'DONE' ? 'text-ok' : p.state === 'WORK' ? 'text-busy' : ''}`}>{place(p)}</td><td className="nums px-4 whitespace-nowrap">{Math.min(p.step + 1, p.steps)} of {p.steps}</td><td className={`nums px-4 whitespace-nowrap ${late ? 'font-bold text-bad' : 'text-muted'}`}>{p.state === 'DONE' ? when(p.since) : since(p.since)}</td></tr>; })}</tbody></table>{data.length === 300 && <p className="border-t border-line px-4 py-2 text-muted">Only the first 300 are shown. Type something to search.</p>}</div>}
        </Panel>
      </div>
      <Panel title="Where pieces get lost or damaged">{!loss ? <Empty>Loading</Empty> : loss.length === 0 ? <Empty>No losses.</Empty> : <>
        <ul className="space-y-2 px-4 py-3" data-testid="losses">{worst.map(([name, n]) => <li key={name} className="grid grid-cols-[130px_minmax(0,1fr)_24px] items-center gap-3"><span className="truncate font-semibold">{name}</span><span className="h-4 rounded-r bg-bad" style={{ width: `${(100 * n) / worst[0][1]}%` }} /><b className="nums text-right">{n}</b></li>)}</ul>
        <ul className="max-h-96 overflow-auto">{loss.map((l) => <li key={l.id} className="border-t border-line px-4 py-2"><button type="button" onClick={() => setOpen(l.piece)} className="font-semibold text-dusk underline-offset-2 hover:underline">{l.part}, {l.no}</button><p className="text-[13px]">{l.text}</p><p className="nums text-[13px] text-muted">{when(l.at)}</p></li>)}</ul></>}</Panel>
      {open !== null && <Modal title="Piece" onClose={() => setOpen(null)}><PieceCard id={open} /></Modal>}
    </div>);
}
