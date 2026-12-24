import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { pictureName } from './lib/pictures';
import { Modal } from './ui';

/** Pictures replaced by your own photo, like 'unis-cobbler-4s-dt-r1/1-1a'. The others were made by the computer from the cutlist. */
const OWN = new Set<string>();
/** What a picture shows: a component, or without a code the whole product. */
export interface Thing { sku: string; code?: string; name: string; size?: string; note?: ReactNode }
const realistic = (t: Thing) => `/parts/${pictureName(t.sku, t.code)}.jpg`, drawing = (t: Thing) => `/parts/${pictureName(t.sku, t.code)}.svg`;

/** One picture. A product without pictures shows nothing here, not a broken image. */
export function Picture({ t, lines = false, className = '', tag = true }: { t: Thing; lines?: boolean; className?: string; tag?: boolean }) {
  const src = lines ? drawing(t) : realistic(t); const [missing, setMissing] = useState(''); if (missing === src) return null;
  return <span className={`relative block overflow-hidden ${lines ? 'bg-white' : 'bg-[#e3e1df]'} ${className}`}><img src={src} alt={`${lines ? 'Drawing' : 'Picture'} of ${t.name}`} onError={() => setMissing(src)} className={`size-full ${lines ? 'object-contain' : 'object-cover'}`} />{tag && !lines && !OWN.has(pictureName(t.sku, t.code)) && <span className="absolute bottom-1.5 left-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[11px] text-white">Sample picture</span>}</span>;
}
/** The realistic picture and the drawing, side by side. Click: large. */
export function Both({ t, className = '' }: { t: Thing; className?: string }) {
  const [big, setBig] = useState(false);
  return <><button type="button" aria-label={`Pictures of ${t.name}, larger`} onClick={() => setBig(true)} className={`grid w-full grid-cols-2 gap-2 ${className}`} data-picture={pictureName(t.sku, t.code)}><Picture t={t} className="aspect-4/3 rounded-lg" /><Picture t={t} lines className="aspect-4/3 rounded-lg border border-line" /></button>{big && createPortal(<BigPicture t={t} onClose={() => setBig(false)} />, document.body)}</>;
}
/** The browser shrinks a large picture roughly, and wood grain then flickers. This makes a good small one. */
async function shrink(i: HTMLImageElement) {
  const w = Math.round(i.clientWidth * devicePixelRatio), h = Math.round((w * i.naturalHeight) / i.naturalWidth); if (!w || i.naturalWidth < w * 2.5) return;
  try { const b = await createImageBitmap(i, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')!.drawImage(b, 0, 0); i.src = c.toDataURL('image/png'); } catch { /* the large one stays */ }
}

const CARD = { w: 256, h: 250 };
/** The small picture in a list. Mouse on it: a card, like at the machines. Click: large, with the drawing. plain: inside another button. */
export function Thumb({ t, className = 'h-11 w-15', plain = false }: { t: Thing; className?: string; plain?: boolean }) {
  const [at, setAt] = useState<[number, number] | null>(null); const [big, setBig] = useState(false); const [missing, setMissing] = useState(false);
  useEffect(() => { if (!at) return; const off = () => setAt(null); window.addEventListener('scroll', off, true); return () => window.removeEventListener('scroll', off, true); }, [at]);
  if (missing) return null;
  const over = (el: Element) => { const r = el.getBoundingClientRect(); setAt([r.right + CARD.w + 20 < innerWidth ? r.right + 10 : Math.max(8, r.left - CARD.w - 10), Math.max(8, Math.min(innerHeight - CARD.h - 8, r.top + r.height / 2 - CARD.h / 2))]); };
  const events = { onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType === 'mouse') over(e.currentTarget); }, onPointerLeave: () => setAt(null) }, look = `block shrink-0 overflow-hidden rounded-md bg-[#e3e1df] ${className}`, image = <img src={realistic(t)} alt="" loading="lazy" onLoad={(e) => void shrink(e.currentTarget)} onError={() => setMissing(true)} className="size-full object-cover" />;
  return (
    <>
      {plain ? <span data-thumb={pictureName(t.sku, t.code)} className={look} {...events}>{image}</span>
        : <button type="button" data-thumb={pictureName(t.sku, t.code)} aria-label={`Picture of ${t.name}`} className={`${look} hover:ring-2 hover:ring-dusk`} {...events} onClick={(e) => { e.stopPropagation(); setAt(null); setBig(true); }}>{image}</button>}
      {at && createPortal(<div data-testid="picture" className="no-print pointer-events-none fixed z-40" style={{ left: at[0], top: at[1], width: CARD.w }}><figure className="photo-card overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-black/10"><Picture t={t} className="aspect-4/3" /><figcaption className="px-3 py-2"><b className="block truncate text-base">{t.name}</b>{t.size && <span className="nums text-[13px] text-muted">{t.size} mm</span>}</figcaption></figure></div>, document.body)}
      {big && createPortal(<div onClick={(e) => e.stopPropagation()}><BigPicture t={t} onClose={() => setBig(false)} /></div>, document.body)}
    </>);
}
/** Large: how it looks, and the drawing with its sizes. The scanner keeps working behind it. */
function BigPicture({ t, onClose }: { t: Thing; onClose: () => void }) {
  useEffect(() => { window.addEventListener('scan-done', onClose); return () => window.removeEventListener('scan-done', onClose); }, [onClose]);
  return (
    <Modal title={t.name} onClose={onClose} wide scanThrough>
      <div className="grid gap-4 md:grid-cols-2" data-testid="big-picture"><Picture t={t} className="aspect-4/3 rounded-lg" /><Picture t={t} lines className="aspect-4/3 rounded-lg border border-line" /></div>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-base">{t.code && <b>{t.code}</b>}{t.size && <span className="nums">{t.size} mm</span>}{t.note}<span className="text-[13px] text-muted">{t.code ? t.sku : ''}</span></p>
      {!OWN.has(pictureName(t.sku, t.code)) && <p className="mt-1 text-[13px] text-muted">Made by the computer from the sizes in the cutlist. Small details can differ from the real piece.</p>}
    </Modal>);
}
