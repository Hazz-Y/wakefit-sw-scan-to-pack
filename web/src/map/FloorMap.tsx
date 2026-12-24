import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Maximize, Minus, Plus } from 'lucide-react';
import type { Row } from '../lib/api';
import { Picture } from '../Pictures';
import { Dots } from './Dots';
import type { MapPiece } from './Walk';
import { COLORS, GANGWAY_NAMES, GANGWAYS, NOTES, PLACES, route as routeOf, SPOTS, VIEW, type Box, type Point } from './layout';
import { PhotoCard, placeCard } from './PhotoCard';

function Text({ at: [x, y], text, size, up, fill = '#4a4450' }: { at: Point; text: string; size: number; up?: boolean; fill?: string }) {
  const lines = text.split('\n');
  return <text x={x} y={y} fontSize={size} fill={fill} textAnchor="middle" transform={up ? `rotate(90 ${x} ${y})` : undefined}>{lines.map((l, i) => <tspan key={i} x={x} y={y + (i - (lines.length - 1) / 2) * size * 1.12 + size * 0.35}>{l}</tspan>)}</text>;
}
/** The drawing itself. It never changes. */
const Drawing = memo(() => (
  <g>
    <rect x={VIEW[0]} y={VIEW[1]} width={VIEW[2]} height={VIEW[3]} fill="#fff" />
    <g stroke="#ece8ef" strokeWidth={0.6}>{Array.from({ length: 14 }, (_, i) => 23 + i * 59.4).map((x) => <line key={x} x1={x} x2={x} y1={56.8} y2={648} />)}{Array.from({ length: 13 }, (_, i) => 56.8 + i * 49.3).map((y) => <line key={y} x1={23} x2={853} y1={y} y2={y} />)}</g>
    {GANGWAYS.map((d) => <path key={d} d={d} fill="#ffe08a" stroke="#d9a514" strokeWidth={0.8} fillRule="evenodd" />)}
    {GANGWAY_NAMES.map((g, i) => <Text key={i} at={g.at} up={g.up} text="GANGWAY" size={11} fill="#7a5a00" />)}
    {PLACES.map((p, i) => <g key={i}><rect x={p.b[0]} y={p.b[1]} width={p.b[2]} height={p.b[3]} fill={COLORS[p.c]} fillOpacity={p.c === 'in' || p.c === 'out' ? 0.6 : 0.8} stroke="#a79fae" strokeWidth={0.6} />{p.text && <Text at={[p.b[0] + p.b[2] / 2, p.b[1] + p.b[3] / 2]} text={p.text} size={p.size ?? 5} up={p.up} fill="#6b6472" />}</g>)}
    {NOTES.map((n, i) => <Text key={i} {...n} fill="#6b6472" />)}
  </g>));

/** Name and counts of a machine. Always the same size on the screen, however far the map is zoomed. */
function Chip({ s, k, alarm, chosen }: { s: Row; k: number; alarm: boolean; chosen: boolean }) {
  const spot = SPOTS[s.id], z = 1 / k; const name = spot.short, w1 = name.length * 6.1 + 12, num = (n: number) => String(n).length * 7 + 9; const wait = s.coming, idle = !s.working && !wait, w = idle ? w1 - 2 : w1 + num(s.working) + num(wait);
  if (idle) return <g transform={`translate(${spot.chip[0]} ${spot.chip[1]}) scale(${z})`}><rect x={-w / 2} y={-8} width={w} height={16} rx={4.5} fill="#fff" fillOpacity={0.94} stroke={alarm ? '#b3261e' : '#49345f'} strokeWidth={alarm ? 2.5 : chosen ? 2 : 0.8} /><text y={3.8} fontSize={11} fontWeight={600} fill="#49345f" textAnchor="middle">{name}</text></g>;
  return (
    <g transform={`translate(${spot.chip[0]} ${spot.chip[1]}) scale(${z})`} className="chip">
      <rect x={-w / 2 - 1.5} y={-10.5} width={w + 3} height={21} rx={6} fill="#fff" stroke={alarm ? '#b3261e' : chosen ? '#49345f' : '#fff'} strokeWidth={alarm || chosen ? 2.5 : 1.5} />
      <rect x={-w / 2} y={-9} width={w} height={18} rx={4.5} fill="#49345f" />
      <text x={-w / 2 + w1 / 2} y={4} fontSize={11.5} fontWeight={700} fill="#fff" textAnchor="middle">{name}</text>
      <rect x={-w / 2 + w1} y={-7.5} width={num(s.working) - 2} height={15} rx={3} fill="#fff" /><text x={-w / 2 + w1 + num(s.working) / 2 - 1} y={4} fontSize={11.5} fontWeight={700} fill="#2563a8" textAnchor="middle" className="nums">{s.working}</text>
      <rect x={-w / 2 + w1 + num(s.working)} y={-7.5} width={num(wait) - 2} height={15} rx={3} fill="#ffe9bd" /><text x={-w / 2 + w1 + num(s.working) + num(wait) / 2 - 1} y={4} fontSize={11.5} fontWeight={700} fill="#6b4700" textAnchor="middle" className="nums">{wait}</text>
    </g>);
}
/** The whole way of one piece: from the wood store over its machines to the packing line. */
function RouteLine({ route }: { route: Row[] }) {
  const { stops, legs } = routeOf(route as { station: string; state: string }[]);
  return <g fill="none" strokeLinejoin="round" strokeLinecap="round" pointerEvents="none">
    {legs.map(({ points, done }, i) => { const d = points.map((p) => p.join(' ')).join('L'); return <g key={i}><path d={`M${d}`} stroke="#fff" strokeWidth={5} opacity={0.8} /><path d={`M${d}`} stroke="#49345f" strokeWidth={2.6} strokeDasharray={done ? undefined : '3 5'} opacity={done ? 1 : 0.75} /></g>; })}
    {stops.map(({ at: [x, y], state }, i) => { return <g key={i}><circle cx={x} cy={y} r={6.5} fill={state === 'DONE' ? '#1f7a4d' : state === 'NEXT' ? '#fff' : '#2563a8'} stroke="#49345f" strokeWidth={1.4} /><text x={x} y={y + 2.9} fontSize={8} fontWeight={700} fill={state === 'NEXT' ? '#49345f' : '#fff'} textAnchor="middle">{i + 1}</text></g>; })}
  </g>;
}

export interface MapProps { data: Row; color: (order: number) => string; only: number | null; station: string | null; piece: Row | null; onStation: (id: string) => void; onPiece: (id: number) => void; /** the machine or piece is closed again */ onNothing: () => void; children?: ReactNode }
export function FloorMap({ data, color, only, station, piece, onStation, onPiece, onNothing, children }: MapProps) {
  const svg = useRef<SVGSVGElement>(null), layer = useRef<SVGGElement>(null), dots = useRef<Dots | null>(null);
  const [view, setView] = useState<Box>(VIEW); const [width, setWidth] = useState(900); const [tip, setTip] = useState<{ x: number; y: number; p: MapPiece } | null>(null); const [over, setOver] = useState<string | null>(null); const card = useRef<HTMLDivElement>(null), shown = over ?? station;
  const k = width / view[2]; const drag = useRef<{ x: number; y: number; view: Box; moved: boolean } | null>(null);

  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setWidth(e.contentRect.width)); o.observe(svg.current!); dots.current = new Dots(layer.current!); return () => { o.disconnect(); dots.current?.stop(); }; }, []);
  useEffect(() => { dots.current?.update(data.pieces, color, data.demo.running ? data.demo.travel : 4000, only, piece?.id ?? null); }, [data, color, only, piece?.id]);

  useLayoutEffect(() => { if (card.current && shown) { const b = SPOTS[shown].boxes[0]; placeCard(card.current, (b[0] - view[0]) * k, (b[0] + b[2] - view[0]) * k, (b[1] + b[3] / 2 - view[1]) * k, width, (width * VIEW[3]) / VIEW[2]); } });
  const zoom = (f: number, cx = 0.5, cy = 0.5) => setView((v) => { const w = Math.min(VIEW[2], Math.max(180, v[2] * f)), h = (w * VIEW[3]) / VIEW[2]; return keep([v[0] + (v[2] - w) * cx, v[1] + (v[3] - h) * cy, w, h]); });
  useEffect(() => { // React listens to the wheel passively, and then the page would scroll too
    const el = svg.current!; const wheel = (e: WheelEvent) => { if (!e.ctrlKey && !e.shiftKey && view[2] === VIEW[2] && e.deltaY > 0) return; e.preventDefault(); const r = el.getBoundingClientRect(); zoom(e.deltaY > 0 ? 1.18 : 1 / 1.18, (e.clientX - r.x) / r.width, (e.clientY - r.y) / r.height); };
    el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel);
  }, [view]);
  const now = Date.now(); const alarm = new Set(data.problems.filter((f: Row) => now - Date.parse(f.at) < 5000).map((f: Row) => f.station));
  const click = (fn: () => void) => () => { if (!drag.current?.moved) fn(); };
  return (
    <div className="relative overflow-hidden rounded-xl border border-line bg-white">
      <svg ref={svg} viewBox={view.join(' ')} role="group" aria-label="SW area layout" className="block w-full touch-none select-none" style={{ aspectRatio: `${VIEW[2]} / ${VIEW[3]}`, cursor: view[2] < VIEW[2] ? 'grab' : undefined }}
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, view, moved: false }; }}
        onPointerMove={(e) => {
          const d = drag.current; if (d && e.buttons) { const dx = e.clientX - d.x, dy = e.clientY - d.y; if (d.moved || Math.hypot(dx, dy) > 5) { d.moved = true; setTip(null); setView(keep([d.view[0] - dx / k, d.view[1] - dy / k, d.view[2], d.view[3]])); } return; }
          const id = Number((e.target as SVGElement).dataset.dot), p = id && dots.current?.piece(id); const r = svg.current!.getBoundingClientRect(); setTip(p ? { x: e.clientX - r.x, y: e.clientY - r.y, p } : null);
        }} onPointerLeave={() => setTip(null)}>
        <Drawing />
        {data.stations.map((s: Row) => { const spot = SPOTS[s.id]; const busy = s.working > 0; return (
          <g key={s.id} data-station={s.id} role="button" tabIndex={0} aria-label={`${s.name}: ${s.working} on the machine, ${s.coming} waiting`} className="station" onPointerEnter={() => setOver(s.id)} onPointerLeave={() => setOver(null)} onClick={click(() => onStation(s.id))} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onStation(s.id); } }}>
            {spot.queue.map((b, i) => <rect key={i} x={b[0]} y={b[1]} width={b[2]} height={b[3]} fill={COLORS.in} fillOpacity={0.75} stroke="#c9a93c" strokeWidth={0.6} />)}
            {spot.on.map((b, i) => <rect key={i} x={b[0]} y={b[1]} width={b[2]} height={b[3]} fill={s.id === 'PACK' ? COLORS.out : 'transparent'} stroke={s.id === 'PACK' ? '#a79fae' : 'none'} strokeWidth={0.6} />)}
            {spot.boxes.map((b, i) => <rect key={i} x={b[0]} y={b[1]} width={b[2]} height={b[3]} rx={1} className="machine" fill={s.id === 'PACK' ? COLORS.conveyor : busy ? '#e4d6ee' : '#f8f5fa'} stroke={alarm.has(s.id) ? '#b3261e' : '#49345f'} strokeWidth={alarm.has(s.id) ? 2.6 : station === s.id ? 2.2 : 1.1} strokeDasharray={spot.unsure ? '3 2' : undefined} />)}
            {spot.text?.map((t, i) => <Text key={i} {...t} fill="#29252d" />)}
          </g>); })}
        {piece && <RouteLine route={piece.route} />}
        <g ref={layer} onClick={(e) => { const id = Number((e.target as SVGElement).dataset.dot); if (id && !drag.current?.moved) onPiece(id); }} />
        <g>{data.stations.map((s: Row) => <g key={s.id} onPointerEnter={() => setOver(s.id)} onPointerLeave={() => setOver(null)} onClick={click(() => onStation(s.id))} style={{ cursor: 'pointer' }}><Chip s={s} k={k} alarm={alarm.has(s.id)} chosen={station === s.id} /></g>)}</g>
      </svg>
      {tip && <div className="pointer-events-none absolute z-10 w-max max-w-64 rounded-lg bg-night px-3 py-2 text-[13px] text-white shadow-lg" style={{ left: Math.min(tip.x + 14, width - 210), ...(tip.y > 330 ? { bottom: `calc(100% - ${tip.y - 14}px)` } : { top: tip.y + 14 }) }}>{(() => { const sku = data.orders.find((o: Row) => o.id === tip.p.o)?.sku; return sku && <Picture t={{ sku, code: tip.p.c, name: tip.p.n }} tag={false} className="mb-2 aspect-4/3 w-44 rounded-md" />; })()}<b className="block">{tip.p.n}</b>{data.orders.find((o: Row) => o.id === tip.p.o)?.no}<br />{tip.p.st === 'DONE' ? 'At the packing line' : `${tip.p.st === 'WORK' ? 'On' : 'Going to'} ${data.stations.find((s: Row) => s.id === tip.p.h)?.name}`}</div>}
      {shown && <PhotoCard ref={card} id={shown} name={data.stations.find((s: Row) => s.id === shown).name} s={data.stations.find((s: Row) => s.id === shown)} onClose={shown === station ? onNothing : undefined} />}
      <div className="absolute right-3 bottom-3 flex flex-col overflow-hidden rounded-lg border border-line bg-white shadow">{([['Zoom in', Plus, () => zoom(1 / 1.5)], ['Zoom out', Minus, () => zoom(1.5)], ['Whole map', Maximize, () => setView(VIEW)]] as const).map(([t, Icon, fn]) => <button key={t} type="button" aria-label={t} title={t} onClick={fn} className="flex size-9 items-center justify-center hover:bg-lavender"><Icon size={18} /></button>)}</div>
      {children}
    </div>);
}
/** The view never leaves the drawing. */
const keep = ([x, y, w, h]: Box): Box => [Math.max(VIEW[0], Math.min(VIEW[0] + VIEW[2] - w, x)), Math.max(VIEW[1], Math.min(VIEW[1] + VIEW[3] - h, y)), w, h];
