import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Maximize, Minus, Navigation, Plus, SquareDashed } from 'lucide-react';
import type { Row } from '../lib/api';
import { Picture } from '../Pictures';
import type { MapProps } from './FloorMap';
import { route } from './layout';
import { loadPhotos, PhotoCard, placeCard } from './PhotoCard';
import { OTHERS } from './three/hall';
import { corners, HEADS, Scene3D, type Hit, type Project } from './three/Scene3D';

/** The hall in 3D. The scene draws the hall, React draws the names and cards on top of it. */
export default function Floor3D({ data, color, only, station, piece, onStation, onPiece, onNothing, force, onFail }: MapProps & { force: boolean; onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null), scene = useRef<Scene3D | null>(null), chips = useRef(new Map<string, HTMLButtonElement>()), stops = useRef(new Map<number, HTMLSpanElement>()), card = useRef<HTMLDivElement>(null), size = useRef(new Map<string, [number, number]>()), last = useRef<Project | null>(null);
  const [hit, setHit] = useState<Hit | null>(null); const [other, setOther] = useState<number | null>(null); const [mouse, setMouse] = useState({ x: 0, y: 0 }); const [follow, setFollow] = useState(false); const way = piece ? route(piece.route) : null;
  const over = hit && 'station' in hit ? hit.station : null, thing = hit && 'other' in hit ? hit.other : null, dot = hit && 'piece' in hit ? data.pieces.find((p: Row) => p.id === hit.piece) : null;
  const shown = over ?? (thing !== null && OTHERS[thing].photo ? thing : (station ?? other)); // a number is one of OTHERS

  // The newest values for the functions that the scene calls.
  const now = useRef({ onStation, onPiece, onNothing, shown, station, way, layout: (_p: Project) => {} });
  const layout = (project: Project) => {
    last.current = project; const el = host.current; if (!el) return; const W = el.clientWidth, H = el.clientHeight, taken: [number, number, number, number][] = [], v = now.current;
    const ids = Object.keys(HEADS); if (v.station) ids.unshift(...ids.splice(ids.indexOf(v.station), 1));
    for (const id of ids) {
      const chip = chips.current.get(id); if (!chip) continue; if (W < 700 && id !== v.station && !('busy' in chip.dataset)) { chip.style.visibility = 'hidden'; continue; } // a phone has room for the busy machines only
      const [x, y] = project(...HEADS[id]), [w, h] = size.current.get(id) ?? [70, 22]; let at: [number, number] | null = null;
      for (const [dx, dy] of [[0, 0], [0, -h], [0, h], [-w * 0.55, -h * 0.5], [w * 0.55, -h * 0.5], [-w * 0.55, h * 0.7], [w * 0.55, h * 0.7], [0, -h * 2], [0, h * 2]]) { const l = x - w / 2 + dx, t = y - h + dy; if (!taken.some(([a, b, c, d]) => l < a + c + 2 && l + w + 2 > a && t < b + d + 2 && t + h + 2 > b)) { at = [l, t]; break; } }
      if (at) taken.push([at[0], at[1], w, h]); chip.style.visibility = at || W > 700 ? 'visible' : 'hidden'; const [l, t] = at ?? [x - w / 2, y - h]; chip.style.transform = `translate(${l.toFixed(1)}px, ${t.toFixed(1)}px)`;
    }
    v.way?.stops.forEach((s, i) => { const el = stops.current.get(i); if (el) { const [x, y] = project(s.at[0], s.at[1], 7); el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`; } });
    if (card.current && v.shown !== null) { const at = corners(v.shown).map((c) => project(...c)), xs = at.map((p) => p[0]), ys = at.map((p) => p[1]); placeCard(card.current, Math.min(...xs), Math.max(...xs), (Math.min(...ys) + Math.max(...ys)) / 2, W, H); }
  };
  now.current = { onStation, onPiece, onNothing, shown, station, way, layout };

  useLayoutEffect(() => {
    try {
      scene.current = new Scene3D(host.current!, { hover: setHit, frame: (p) => now.current.layout(p), pick: (h) => { setOther(null); if (!h) now.current.onNothing(); else if ('station' in h) now.current.onStation(h.station); else if ('piece' in h) now.current.onPiece(h.piece); else setOther(OTHERS[h.other].photo ? h.other : null); } }, force);
    } catch (e) { console.warn('3D is not possible here:', (e as Error).message); onFail(); }
    const t = setTimeout(() => loadPhotos(Object.keys(HEADS)), 1200); return () => { clearTimeout(t); scene.current?.dispose(); scene.current = null; };
  }, []);
  useEffect(() => { const t = Date.now(); scene.current?.setData(data.stations, new Set(data.problems.filter((f: Row) => t - Date.parse(f.at) < 5000).map((f: Row) => f.station)), data.pieces, color, data.demo.running ? data.demo.travel : 4000, only); }, [data, color, only]);
  useEffect(() => { if (station) setOther(null); scene.current?.setStation(station); }, [station]);
  useEffect(() => scene.current?.setHover(over), [over]);
  const steps = piece?.route.map((r: Row) => r.state).join(); useEffect(() => { scene.current?.setPiece(piece?.id ?? null, way?.legs ?? null); if (!piece) setFollow(false); }, [piece?.id, steps]);
  useLayoutEffect(() => { for (const [id, el] of chips.current) size.current.set(id, [el.offsetWidth, el.offsetHeight]); if (last.current) layout(last.current); });

  const buttons = [['Zoom in', Plus, () => scene.current?.zoom(1 / 1.45)], ['Zoom out', Minus, () => scene.current?.zoom(1.45)], ['Whole map', Maximize, () => { setFollow(false); scene.current?.whole(); }], ['From above', SquareDashed, () => { setFollow(false); scene.current?.top(); }]] as const;
  return (
    <div ref={host} className="map-3d relative overflow-hidden rounded-xl select-none" role="group" aria-label="SW area in 3D" style={{ aspectRatio: '904 / 606' }} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMouse({ x: e.clientX - r.x, y: e.clientY - r.y }); }} onPointerDown={() => setFollow(false)}>
      <div className="pointer-events-none absolute inset-0">
        {way?.stops.map((s, i) => <span key={i} ref={(el) => { if (el) stops.current.set(i, el); else stops.current.delete(i); }} className={`absolute top-0 left-0 flex size-5.5 items-center justify-center rounded-full border-2 border-white text-xs font-bold shadow ${s.state === 'DONE' ? 'bg-ok text-white' : s.state === 'NEXT' ? 'bg-white text-dusk' : 'bg-[#d6246c] text-white'}`}>{i + 1}</span>)}
        {data.stations.map((s: Row) => <button key={s.id} type="button" data-station={s.id} data-busy={s.working || s.coming ? '' : undefined} ref={(el) => { if (el) chips.current.set(s.id, el); else chips.current.delete(s.id); }} aria-label={`${s.name}: ${s.working} on the machine, ${s.coming} waiting`} onClick={() => onStation(s.id)} onPointerEnter={() => setHit({ station: s.id })} onPointerLeave={() => setHit(null)} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setHit({ station: s.id }); }} onBlur={() => setHit(null)}
          className={`chip-3d pointer-events-auto absolute top-0 left-0 flex h-5.5 items-center gap-1 rounded-md px-1.5 text-xs font-bold whitespace-nowrap shadow-md ${s.working || s.coming ? 'bg-dusk text-white' : 'bg-white/90 text-dusk'} ${station === s.id ? 'ring-2 ring-[#ff3d8b]' : over === s.id ? 'ring-2 ring-white' : ''}`}>{s.short}{(s.working > 0 || s.coming > 0) && <><span className="nums rounded bg-white px-1 text-busy">{s.working}</span><span className="nums rounded bg-[#ffe9bd] px-1 text-[#6b4700]">{s.coming}</span></>}</button>)}
      </div>
      {shown !== null && (typeof shown === 'string' ? <PhotoCard ref={card} id={shown} name={data.stations.find((s: Row) => s.id === shown).name} s={data.stations.find((s: Row) => s.id === shown)} onClose={shown === station ? onNothing : undefined} /> : <PhotoCard ref={card} id={OTHERS[shown].photo!} name={OTHERS[shown].name} onClose={shown === other ? () => setOther(null) : undefined} />)}
      {(dot || (thing !== null && !OTHERS[thing].photo)) && <div className="pointer-events-none absolute z-10 w-max max-w-64 rounded-lg bg-night px-3 py-2 text-[13px] text-white shadow-lg" style={{ left: Math.min(mouse.x + 14, (host.current?.clientWidth ?? 900) - 210), ...(mouse.y > 330 ? { bottom: `calc(100% - ${mouse.y - 14}px)` } : { top: mouse.y + 14 }) }}>{dot ? <>{(() => { const sku = data.orders.find((o: Row) => o.id === dot.o)?.sku; return sku && <Picture t={{ sku, code: dot.c, name: dot.n }} tag={false} className="mb-2 aspect-4/3 w-44 rounded-md" />; })()}<b className="block">{dot.n}</b>{data.orders.find((o: Row) => o.id === dot.o)?.no}<br />{dot.st === 'DONE' ? 'At the packing line' : `${dot.st === 'WORK' ? 'On' : 'Going to'} ${data.stations.find((s: Row) => s.id === dot.h)?.name}`}</> : <b>{OTHERS[thing!].name}</b>}</div>}
      <p className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-night/75 px-2 py-1 text-xs text-white max-sm:hidden">Drag: turn. Right button: move. Wheel: zoom.</p>
      {piece && piece.state !== 'DONE' && <button type="button" aria-pressed={follow} onPointerDown={(e) => e.stopPropagation()} onClick={() => { scene.current?.setFollow(!follow); setFollow(!follow); }} className={`absolute top-3 right-3 flex h-9 items-center gap-2 rounded-lg px-3 font-semibold shadow ${follow ? 'bg-[#d6246c] text-white' : 'bg-white text-dusk hover:bg-lavender'}`}><Navigation size={16} />{follow ? 'Following' : 'Follow this piece'}</button>}
      <div className="absolute right-3 bottom-3 flex flex-col overflow-hidden rounded-lg bg-white shadow">{buttons.map(([t, Icon, fn]) => <button key={t} type="button" aria-label={t} title={t} onClick={fn} className="flex size-9 items-center justify-center text-ink hover:bg-lavender"><Icon size={18} /></button>)}</div>
    </div>);
}
