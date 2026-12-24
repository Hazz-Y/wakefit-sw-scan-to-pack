import type { Ref } from 'react';
import { X } from 'lucide-react';
import type { Row } from '../lib/api';

/** Photos given by Wakefit. The others are free sample photos of a similar machine (see CREDITS.txt next to them). */
const OWN = new Set(['BEAM', 'COSTA', 'KDT', 'MORT', 'PR', 'ROVER']);
export const photo = (id: string) => `/machines/${id}.jpg`;
/** Loads all photos once the map stands, so that they open at once. */
export const loadPhotos = (ids: string[]) => { for (const id of [...ids, 'COSTA']) new Image().src = photo(id); };
export const CARD = { w: 236, h: 236 };

/** The small photo that opens at a machine. s: its counts, when it is a step of the cutlist. */
export function PhotoCard({ id, name, s, onClose, ref }: { id: string; name: string; s?: Row; onClose?: () => void; ref?: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} data-testid="photo" className="pointer-events-none absolute top-0 left-0 z-20" style={{ width: CARD.w }}>
      <figure key={id} className="photo-card overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-black/10">
        <div className="relative h-36 bg-lavender"><img src={photo(id)} alt={name} className="size-full object-cover" />{!OWN.has(id) && <span className="absolute bottom-1.5 left-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[11px] text-white">Sample photo</span>}
          {onClose && <button type="button" aria-label="Close photo" onClick={onClose} className="pointer-events-auto absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black"><X size={16} /></button>}</div>
        <figcaption className="px-3 py-2"><b className="text-base">{name}</b>{s ? <span className="nums mt-0.5 flex gap-3 text-[13px]"><span><b className="text-busy">{s.working}</b> working</span><span><b className="text-warn">{s.coming}</b> waiting</span><span><b className="text-ok">{s.done}</b> done</span></span> : <span className="block text-[13px] text-muted">Not a step of the cutlist</span>}</figcaption>
      </figure>
    </div>);
}
/** Puts the card beside a machine that is seen from x0 to x1, always inside the map of w by h. */
export function placeCard(el: HTMLElement, x0: number, x1: number, y: number, w: number, h: number) {
  const high = el.offsetHeight || CARD.h, right = w - 54 - x1, left = right > CARD.w + 14 || right > x0 ? x1 + 14 : x0 - 14 - CARD.w; // 54: the zoom buttons
  el.style.transform = `translate(${Math.round(Math.max(6, Math.min(w - CARD.w - 54, left)))}px, ${Math.round(Math.max(6, Math.min(h - high - 6, y - high * 0.55)))}px)`;
}
