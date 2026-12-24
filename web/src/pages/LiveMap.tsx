import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Pause, Play, RotateCcw } from 'lucide-react';
import { clock, post, since, useApi, type Row } from '../lib/api';
import { FloorMap } from '../map/FloorMap';
import { SPOTS } from '../map/layout';
import { Thumb } from '../Pictures';
import { Button, Demo, Empty, Problem } from '../ui';
import { PieceCard } from './PieceCard';

const Floor3D = lazy(() => import('../map/Floor3D')); // large, so only loaded when it is shown

/** Three colours that can be told apart by everyone, also on the gangway. More orders than that are grey. */
const HUES = ['#257de0', '#c2410c', '#00806a'], OTHER = '#6b6472';
/** An order keeps its colour until it is finished. */
function useColors(orders: Row[] | undefined) {
  const slot = useRef(new Map<number, number>());
  if (orders) { const open = new Set(orders.map((o) => o.id)); for (const id of slot.current.keys()) if (!open.has(id)) slot.current.delete(id); for (const o of orders) if (!slot.current.has(o.id)) { const free = HUES.findIndex((_, i) => ![...slot.current.values()].includes(i)); if (free >= 0) slot.current.set(o.id, free); } }
  return useCallback((id: number) => HUES[slot.current.get(id) ?? -1] ?? OTHER, []);
}
type Side = { station: string } | { piece: number } | null;

export function LiveMap() {
  const { data, error } = useApi<Row>('/live'); const color = useColors(data?.orders); const [side, setSide] = useState<Side>(null); const [only, setOnly] = useState<number | null>(null); const [tab, setTab] = useState<'machines' | 'feed' | 'problems'>('machines'); const [ask, setAsk] = useState(false);
  const [view, setView] = useState(() => localStorage.getItem('map') ?? 'auto'); const [failed, setFailed] = useState(false); const flat = view === '2D' || failed; // auto: 3D when the computer has a graphics card
  const show = (v: string) => { localStorage.setItem('map', v); setView(v); setFailed(false); };
  const piece = side && 'piece' in side ? side.piece : null; const station = side && 'station' in side ? side.station : null; const { data: chosen } = useApi<Row>(piece ? `/pieces/${piece}` : null);
  if (!data) return error ? <Problem>{error}</Problem> : <p className="text-muted">Loading</p>;
  const demo = data.demo; const control = (b: Row) => void post('/demo', b); const has = data.orders.some((o: Row) => o.demo); const focus = data.orders.some((o: Row) => o.id === only) ? only : null;
  const map = { data: { ...data, stations: data.stations.map((s: Row) => ({ ...s, short: SPOTS[s.id].short })) }, color, only: focus, station, piece: chosen ?? null, onStation: (s: string) => setSide({ station: s }), onPiece: (p: number) => setSide({ piece: p }), onNothing: () => setSide(null) };
  const sum = (k: string) => data.stations.reduce((n: number, s: Row) => n + s[k], 0);
  return (
    <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-center">
      <div className="min-w-0 space-y-3 xl:max-w-[calc((100vh-200px)*1.49)] xl:flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-2 text-xl font-bold">SW area, live</h1>
          {demo.running ? <Button onClick={() => control({ action: 'pause' })}><Pause size={16} />Pause</Button> : <Button kind="primary" onClick={() => control({ action: 'start' })}><Play size={16} />{has ? 'Continue simulation' : 'Start simulation'}</Button>}
          <div className="flex overflow-hidden rounded-lg border border-line bg-white" role="group" aria-label="Speed">{['slow', 'normal', 'fast'].map((s) => <button key={s} type="button" aria-pressed={demo.speed === s} onClick={() => control({ speed: s })} className={`h-9.5 px-3 font-semibold capitalize ${demo.speed === s ? 'bg-lavender text-dusk' : 'text-muted hover:bg-paper'}`}>{s}</button>)}</div>
          <div className="flex overflow-hidden rounded-lg border border-line bg-white" role="group" aria-label="View">{['3D', '2D'].map((v) => <button key={v} type="button" aria-pressed={flat === (v === '2D')} onClick={() => show(v)} className={`h-9.5 px-3 font-semibold ${flat === (v === '2D') ? 'bg-lavender text-dusk' : 'text-muted hover:bg-paper'}`}>{v}</button>)}</div>
          {has && (ask ? <span className="flex items-center gap-2"><span>Delete the demo orders?</span><Button kind="bad" onClick={() => { control({ action: 'reset' }); setAsk(false); setSide(null); }}>Delete</Button><Button onClick={() => setAsk(false)}>Cancel</Button></span> : <Button onClick={() => setAsk(true)}><RotateCcw size={16} />Clear demo</Button>)}
          <span className="ml-auto flex items-center gap-3 text-[13px]"><span className="flex items-center gap-1.5"><b className="nums rounded border border-line bg-white px-1.5 text-busy">2</b>on machine</span><span className="flex items-center gap-1.5"><b className="nums rounded bg-[#ffe9bd] px-1.5 text-[#6b4700]">5</b>waiting</span></span>
        </div>
        {failed && view === '3D' && <Problem>This computer cannot show the 3D map. The 2D map shows the same.</Problem>}
        {flat ? <FloorMap {...map} /> : <Suspense fallback={<div className="map-3d flex items-center justify-center rounded-xl text-white" style={{ aspectRatio: '904 / 606' }}>Loading the 3D map</div>}><Floor3D key={view} {...map} force={view === '3D'} onFail={() => setFailed(true)} /></Suspense>}
        {data.orders.length === 0 ? <p className="text-base">Nothing is moving now. Press <b>Start simulation</b> to see how it works, or <Link to="/orders" className="font-semibold text-dusk underline">start a real order</Link>.</p>
          : <ul className="flex flex-wrap gap-2">{data.orders.map((o: Row) => <li key={o.id} className="max-w-96 min-w-56 flex-1 basis-56"><button type="button" data-order={o.id} aria-pressed={focus === o.id} title="Show only this order" onClick={() => setOnly(focus === o.id ? null : o.id)} className={`flex h-10 w-full items-center gap-2 rounded-lg border bg-white px-3 ${focus === o.id ? 'border-dusk ring-2 ring-dusk' : 'border-line hover:bg-lavender'}`}><span className="size-3 shrink-0 rounded-full" style={{ background: color(o.id) }} /><b>{o.no}</b><span className="min-w-0 flex-1 truncate text-left text-muted">{o.qty} × {o.sku}</span><b className="nums">{o.done}/{o.total}</b></button></li>)}</ul>}
      </div>

      <aside className="min-w-0 rounded-xl border border-line bg-white xl:w-[370px] xl:shrink-0 xl:sticky xl:top-4 xl:flex xl:max-h-[calc(100vh-96px)] xl:flex-col">
        {side ? <><button type="button" onClick={() => setSide(null)} className="flex w-full items-center gap-2 border-b border-line px-4 py-3 text-left font-semibold text-dusk hover:bg-lavender"><ArrowLeft size={18} />All machines</button><div className="min-h-0 overflow-auto p-4">{piece ? <PieceCard key={piece} id={piece} /> : <StationCard s={data.stations.find((x: Row) => x.id === station)} color={color} demo={demo} onHand={(v) => control({ station, byHand: v })} onPiece={(p) => setSide({ piece: p })} />}</div></>
          : <>
            <dl className="grid grid-cols-3 divide-x divide-line border-b border-line text-center">{[['On the floor', sum('working') + sum('coming')], ['Still raw wood', sum('make')], ['Packed today', data.stations.find((s: Row) => s.id === 'PACK').done]].map(([t, v]) => <div key={t} className="py-2.5"><dd className="nums text-2xl font-bold">{v}</dd><dt className="text-[13px] text-muted">{t}</dt></div>)}</dl>
            <div className="flex border-b border-line">{([['machines', 'Machines'], ['feed', 'All scans'], ['problems', 'Problems']] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`h-11 flex-1 border-b-3 font-semibold ${tab === k ? 'border-dusk text-dusk' : 'border-transparent text-muted hover:bg-paper'}`}>{t}</button>)}</div>
            <div className="min-h-0 overflow-auto">{tab === 'machines' ? <table className="w-full"><thead className="sticky top-0 bg-white text-[13px] text-muted"><tr>{['Machine', 'To make', 'Working', 'Waiting', 'Done'].map((h, i) => <th key={h} className={`px-1.5 py-1.5 whitespace-nowrap font-medium ${i ? 'text-right' : 'pl-4 text-left'}`}>{h}</th>)}</tr></thead>
              <tbody>{data.stations.map((s: Row) => <tr key={s.id} onClick={() => setSide({ station: s.id })} className="cursor-pointer border-t border-line hover:bg-lavender"><td className="py-1 pl-4"><button type="button" className="text-left font-semibold whitespace-nowrap">{s.name}</button></td>{[s.make, s.working, s.coming, s.done].map((v, i) => <td key={i} className={`nums px-1.5 last:pr-4 text-right ${v ? (i === 1 ? 'font-bold text-busy' : i === 2 ? 'font-bold text-warn' : '') : 'text-[#b9b2bf]'}`}>{v}</td>)}</tr>)}</tbody></table>
              : data[tab].length === 0 ? <Empty>{tab === 'feed' ? 'Nothing yet.' : 'No problems.'}</Empty> : <ul>{data[tab].map((f: Row) => <li key={f.id} className={`border-t border-line px-4 py-2 ${f.ok ? '' : 'bg-[#fdf1f0]'}`}><span className="flex justify-between gap-2"><b className={f.ok ? '' : 'text-bad'}>{f.ok ? '' : f.kind === 'LOSS' ? 'Loss: ' : f.kind === 'STOP' ? 'Stop: ' : 'Check: '}{f.name}</b><span className="nums text-[13px] text-muted">{clock(f.at)}</span></span>{f.part && <button type="button" onClick={() => setSide({ piece: f.piece })} className="block text-left font-medium text-dusk underline-offset-2 hover:underline">{f.part}, {f.no}</button>}<p className="text-[13px]">{!f.ok && <b>Reason: </b>}{f.text}</p>{f.fix && <p className="text-[13px]"><b>Solution: </b>{f.fix}</p>}</li>)}</ul>}</div></>}
      </aside>
    </div>);
}

function StationCard({ s, color, demo, onHand, onPiece }: { s: Row; color: (o: number) => string; demo: Row; onHand: (v: boolean) => void; onPiece: (id: number) => void }) {
  const { data } = useApi<Row[]>(`/pieces?station=${s.id}`); const hand = demo.byHand.includes(s.id);
  const list = (state: string) => data?.filter((p) => p.state === state && (p.step > 0 || p.state === 'WORK')) ?? [];
  const row = (p: Row) => <li key={p.id}><button type="button" onClick={() => onPiece(p.id)} className="flex w-full items-center gap-2 border-t border-line py-1 text-left hover:bg-lavender"><span className="size-2.5 shrink-0 rounded-full" style={{ background: color(p.order) }} /><Thumb plain t={{ sku: p.sku, code: p.code, name: p.name, size: p.size }} className="h-9 w-12" /><span className="min-w-0 flex-1 truncate"><b>{p.name}</b> <span className="text-muted">{p.nr}/{p.total} · {p.no}</span></span><span className="text-[13px] whitespace-nowrap text-muted">{since(p.since)}</span></button></li>;
  return (
    <div className="space-y-4" data-testid="station">
      <h2 className="text-xl font-bold">{s.name}</h2>
      <dl className="grid grid-cols-4 gap-2 text-center">{[['To make', s.make], ['Working', s.working], ['Waiting', s.coming], ['Done today', s.done]].map(([t, v]) => <div key={t} className="rounded-lg bg-lavender py-2"><dd className="nums text-2xl font-bold">{v}</dd><dt className="text-xs">{t}</dt></div>)}</dl>
      {s.loss > 0 && <p className="rounded-lg bg-[#fbe7e5] px-3 py-2 font-semibold text-bad">{s.loss} piece(s) lost or damaged here</p>}
      <a href={`/m/${s.id}`} target="_blank" rel="noreferrer" className="flex h-10 items-center justify-center gap-2 rounded-lg bg-dusk font-semibold text-white hover:bg-night"><ExternalLink size={16} />Open the screen of this machine</a>
      <label className="flex cursor-pointer items-start gap-2"><input type="checkbox" className="mt-0.5 size-4 accent-[#49345f]" checked={hand} onChange={(e) => onHand(e.target.checked)} /><span><b>I will work on this machine myself</b><span className="block text-[13px] text-muted">The simulation leaves it alone. Demo pieces wait here until you scan them.</span></span></label>
      {([['On the machine', 'WORK'], ['Waiting', 'WAIT']] as const).map(([t, k]) => <div key={k}><h3 className="mb-1 font-bold">{t}</h3>{list(k).length ? <ul>{list(k).slice(0, 60).map(row)}</ul> : <p className="text-muted">None</p>}</div>)}
      {demo.running && <p className="text-[13px] text-muted"><Demo /> The simulation is running.</p>}
    </div>);
}
