import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, QrCode, X, XCircle } from 'lucide-react';
import { qrUrl } from './lib/api';

const KIND = { primary: 'bg-dusk text-white hover:bg-night', plain: 'border border-line bg-white hover:bg-lavender', ok: 'bg-ok text-white hover:bg-[#17603c]', bad: 'bg-bad text-white hover:bg-[#8f1d17]', outlineBad: 'border-2 border-bad bg-white text-bad hover:bg-[#fbe7e5]' };
export function Button({ kind = 'plain', big = false, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof KIND; big?: boolean }) {
  return <button type="button" {...p} className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 ${big ? 'h-14 px-5 text-lg' : 'h-10 px-4'} ${KIND[kind]} ${className}`} />;
}
export const Panel = ({ title, note, children, className = '' }: { title: ReactNode; note?: ReactNode; children: ReactNode; className?: string }) => <section className={`min-w-0 overflow-hidden rounded-xl border border-line bg-white ${className}`}><header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-lavender px-4 py-2.5"><h2 className="text-base font-bold">{title}</h2>{note && <span className="text-[13px] text-muted">{note}</span>}</header>{children}</section>;
export const Empty = ({ children }: { children: ReactNode }) => <p className="px-4 py-5 text-muted">{children}</p>;
export const Demo = () => <span className="rounded bg-warn px-1.5 py-0.5 text-[11px] font-bold text-white">DEMO</span>;
/** done of total, as a bar. */
export const Bar = ({ done, total, color = '#1f7a4d' }: { done: number; total: number; color?: string }) => <span className="block h-2 w-full overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full" style={{ width: `${total ? (100 * done) / total : 0}%`, background: color }} /></span>;
export const Problem = ({ children }: { children: ReactNode }) => <p role="alert" className="rounded-lg bg-[#fbe7e5] px-4 py-3 font-medium text-bad">{children}</p>;

export type OnQr = ((q: { code: string; caption: string }) => void) | undefined;
export const QrButton = ({ code, caption, onQr }: { code: string; caption: string; onQr: NonNullable<OnQr> }) => <button type="button" aria-label={`Show QR for ${caption}`} title="Show QR" data-practice={code} onClick={() => onQr({ code, caption })} className="rounded-md border border-line bg-white p-1 text-dusk hover:bg-lavender"><QrCode size={18} /></button>;

/** scanThrough: the scanner keeps working behind it, so a code on the screen can be scanned. */
export function Modal({ title, onClose, children, footer, wide = false, scanThrough = false }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; scanThrough?: boolean }) {
  const box = useRef<HTMLDivElement>(null); const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    if (!scanThrough) box.current?.focus(); // the box itself, not a button: a stray scan must not press anything
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [scanThrough]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-night/60 p-4">
      <div ref={box} role="dialog" aria-modal={!scanThrough} aria-label={title} tabIndex={-1} data-scan-through={scanThrough || undefined} className={`flex max-h-[94vh] w-full flex-col rounded-xl bg-white outline-none ${wide ? 'max-w-6xl' : 'max-w-md'}`}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3"><h2 className="text-lg font-bold">{title}</h2><button type="button" aria-label="Close" onClick={onClose} className="rounded-md p-1.5 text-muted hover:bg-lavender"><X size={20} /></button></div>
        <div className="min-h-0 overflow-auto p-5">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>);
}
export function BigQr({ code, caption, onClose, children }: { code: string; caption: string; onClose: () => void; children?: ReactNode }) {
  useEffect(() => { window.addEventListener('scan-done', onClose); return () => window.removeEventListener('scan-done', onClose); }, [onClose]);
  return <Modal title="Scan this from the screen" onClose={onClose} scanThrough><img src={qrUrl(code)} alt={`QR ${code}`} className={`mx-auto ${children ? 'w-60' : 'w-72'}`} /><p className="mt-2 text-center text-lg font-bold break-all" data-testid="big-code">{code}</p><p className="text-center text-muted">{caption}</p>{children}</Modal>;
}
export interface Result { ok: boolean; warn?: boolean; title: string; text: string; fix?: string | null }
/** The answer to the last scan: what happened and, when it is wrong, how to correct it. */
export function ResultPanel({ result: r }: { result: Result | null }) {
  return (
    <div role="status" aria-live="assertive" data-testid="result" className={`flex min-h-24 items-center gap-4 rounded-lg px-5 py-4 ${!r ? 'border border-dashed border-line text-muted' : !r.ok ? 'bg-bad text-white' : r.warn ? 'bg-warn text-white' : 'bg-ok text-white'}`}>
      {!r ? 'Each scan shows OK or Stop here.' : <>{r.ok && r.warn ? <AlertTriangle size={44} className="shrink-0" /> : r.ok ? <CheckCircle2 size={44} className="shrink-0" /> : <XCircle size={44} className="shrink-0" />}<div className="min-w-0 text-base break-words"><div className="text-2xl font-bold">{r.title}</div><p>{r.fix && <b>Reason: </b>}{r.text}</p>{r.fix && <p className="mt-1"><b>Solution:</b> {r.fix}</p>}</div></>}
    </div>);
}