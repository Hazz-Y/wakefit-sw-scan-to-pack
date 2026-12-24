import { useCallback, useState } from 'react';
import { ArrowRight, Check, Printer, Trash2 } from 'lucide-react';
import { post, printPage, qrUrl, since, useApi, type Row } from '../lib/api';
import { Both, Thumb, type Thing } from '../Pictures';
import { beep, ScanField } from '../scanner/ScanField';
import { Bar, BigQr, Button, Demo, Empty, Modal, Panel, Problem, QrButton, ResultPanel, type Result } from '../ui';

const stored = (k: string) => { const [on, set] = useState(() => localStorage.getItem(k) === '1'); return [on, (v: boolean) => { set(v); localStorage.setItem(k, v ? '1' : '0'); }] as const; };

/** The simple screen of one machine: scan, work, stick the new label, scan it. */
export function Station({ id, admin }: { id: string; admin: boolean }) {
  const { data, error } = useApi<Row>(`/m/${id}`); const [result, setResult] = useState<Result | null>(null); const [labels, setLabels] = useState<Row[]>([]); const [part, setPart] = useState<Row | null>(null);
  const [auto, setAuto] = stored('auto-print'); const [practice, setPractice] = stored('practice'); const [ask, setAsk] = useState<Row | null>(null);
  const [big, setBig] = useState<{ code: string; caption: string; thing?: Thing } | null>(null); const closeBig = useCallback(() => setBig(null), []); const onQr = admin && practice ? setBig : undefined;

  const act = async (what: string, body: Row) => {
    try {
      const r = await post(`/m/${id}/${what}`, body);
      if (what === 'reprint') { setPart({ ...r, code: r.part, no: r.order, title: 'This piece' }); setLabels([r]); setResult({ ok: true, title: 'Same label again', text: `${r.name}. Print it and stick it on.` }); } else { setPart(r.part ? { ...r.part, title: what === 'make' ? 'Make this' : what === 'scan' ? 'You scanned this' : 'This piece', many: what === 'make' ? r.labels.length : 0 } : null); setResult({ ok: r.ok, warn: r.warn, title: r.title, text: r.message, fix: r.fix }); if (r.labels) setLabels(r.labels); else if (r.ok) setLabels((l) => l.filter((x) => x.piece !== r.piece)); }
      beep(r.ok !== false); if (auto && (r.labels || what === 'reprint')) setTimeout(printPage, 60); // when the new label is on the page
    } catch (e) { setPart(null); setResult({ ok: false, title: 'Stop', text: (e as Error).message }); beep(false); }
  };
  if (!data) return error ? <Problem>{error}</Problem> : <p className="text-muted">Loading</p>;
  const pack = id === 'PACK'; const n = data.counts;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[460px_minmax(0,1fr)] print:block">
      <section className="space-y-4 lg:sticky lg:top-5">
        <div className="no-print space-y-4">
          <ScanField label={pack ? 'Scan the piece' : 'Scan a label'} onScan={(code) => act('scan', { code })} />
          <ResultPanel result={result} />
          {part && <Scanned p={part} />}
        </div>
        {labels.length > 0 && <div data-testid="new-labels">
          <div className="no-print mb-3 flex items-center justify-between gap-3"><h2 className="text-lg font-bold">{labels.length === 1 ? 'New label' : `${labels.length} new labels`}</h2><Button kind="primary" big onClick={printPage}><Printer size={20} />{labels.length === 1 ? 'Print' : 'Print all'}</Button></div>
          <div className="max-h-[60vh] space-y-3 overflow-auto print:max-h-none print:space-y-0 print:overflow-visible">{labels.map((l) => <Label key={l.code} l={l} />)}</div>
          <p className="no-print mt-3 text-base">After the work, stick {labels.length === 1 ? 'it' : 'each one'} on the piece and <b>scan it</b>.</p>
        </div>}
        <div className="no-print space-y-2">
          {!pack && <label className="flex cursor-pointer items-center gap-2 text-muted"><input type="checkbox" className="size-4 accent-[#49345f]" checked={auto} onChange={(e) => setAuto(e.target.checked)} />Print new labels at once</label>}
          {admin && <label className="flex cursor-pointer items-center gap-2 text-muted"><input type="checkbox" className="size-4 accent-[#49345f]" checked={practice} onChange={(e) => setPractice(e.target.checked)} />Practice: show QR codes on this screen (admin only)</label>}
        </div>
      </section>

      <div className="no-print min-w-0 space-y-5">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">{(pack ? [['Coming here', n.coming], ['Packed today', n.done]] : [['To make', n.make], ['On machine now', n.working], ['Coming here', n.coming], ['Done today', n.done]]).map(([t, v]) => <div key={t} className="rounded-xl border border-line bg-white px-4 py-2.5"><dt className="text-muted">{t}</dt><dd className="nums text-3xl font-bold" data-count={t}>{v}</dd></div>)}</dl>
        {data.make.length > 0 && <Panel title="1. Make these from raw wood" note="No label yet. Print a label for each piece you make.">
          <ul>{data.make.map((m: Row) => <Make key={m.part} m={m} onPrint={(count) => act('make', { part: m.part, count })} />)}</ul></Panel>}
        {!pack && <Panel title="On the machine now" note="After the work: stick the new label, scan it.">
          {data.working.length === 0 ? <Empty>Nothing is on this machine.</Empty> : <ul>{data.working.map((p: Row) => (
            <li key={p.id} data-working={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2.5"><Thumb t={thing(p)} className={THUMB} /><Piece p={p} /><Work text={p.work} /><span className="flex items-center gap-1.5 whitespace-nowrap"><ArrowRight size={16} className="text-muted" />next <b>{p.next}</b></span>
              <span className="ml-auto flex items-center gap-2">{onQr && p.label && <QrButton code={p.label.qr} caption={`New label: ${p.name}`} onQr={(q) => onQr({ ...q, thing: thing(p) })} />}<Button onClick={() => act('reprint', { piece: p.id })}><Printer size={16} />New label again</Button><Button className="text-bad" onClick={() => setAsk(p)}><Trash2 size={16} />Damaged</Button></span></li>))}</ul>}
        </Panel>}
        <Panel title={pack ? 'Coming to packing' : 'Coming here'} note={pack ? undefined : 'Scan the label when the piece arrives.'}>
          {data.coming.length === 0 ? <Empty>Nothing is on its way.</Empty> : <ul>{data.coming.map((p: Row) => (
            <li key={p.id} data-coming={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2.5"><Thumb t={thing(p)} className={THUMB} /><Piece p={p} />{p.work && <Work text={p.work} />}<span className="whitespace-nowrap text-muted">from {p.from}, {since(p.since)}</span><span className="ml-auto flex items-center gap-2">{onQr && p.label && <QrButton code={p.label.qr} caption={p.name} onQr={(q) => onQr({ ...q, thing: thing(p) })} />}<Button onClick={() => act('reprint', { piece: p.id })}><Printer size={16} />Label lost</Button></span></li>))}</ul>}
          {n.coming > data.coming.length && <p className="border-t border-line px-4 py-2 text-muted">and {n.coming - data.coming.length} more</p>}
        </Panel>
        {pack && <Panel title="Orders" note="An order is complete when every piece has been scanned here.">{data.orders.length === 0 ? <Empty>No open orders.</Empty> : <ul>{data.orders.map((o: Row) => <li key={o.id} className="grid grid-cols-[auto_90px_minmax(0,1fr)_minmax(80px,200px)_auto] items-center gap-4 border-t border-line px-4 py-2"><Thumb t={{ sku: o.sku, name: o.sku }} className={THUMB} /><span className="flex items-center gap-2 font-bold">{o.no}</span><span className="truncate">{o.qty} × {o.sku}</span><Bar done={o.done} total={o.total} /><b className="nums">{o.done} / {o.total}</b></li>)}</ul>}</Panel>}
      </div>
      {ask && <Modal title="Is this piece damaged?" onClose={() => setAsk(null)} footer={<><Button onClick={() => setAsk(null)}>Cancel</Button><Button kind="bad" onClick={() => { void act('damaged', { piece: ask.id }); setAsk(null); }}>Yes, make a new one</Button></>}><p className="text-base"><b>{ask.name}</b>, piece {ask.nr} of {ask.total}, {ask.no}</p><p className="mt-2 text-base">Its labels stop working. A new piece is put on the list of its first machine.</p></Modal>}
      {big && <BigQr code={big.code} caption={big.caption} onClose={closeBig}>{big.thing && <Both t={big.thing} className="mt-3" />}</BigQr>}
    </div>);
}
const THUMB = 'h-13 w-17', thing = (p: Row): Thing => ({ sku: p.sku, code: p.code, name: p.name, size: p.size });
/** The piece in the hand must look like this. */
const Scanned = ({ p }: { p: Row }) => (
  <figure data-testid="scanned" className="rounded-xl border-2 border-dusk bg-white p-2.5">
    <figcaption className="mb-2 flex items-baseline justify-between gap-3 px-0.5"><b className="text-base">{p.title}</b><span className="text-[13px] text-muted">{p.many > 1 ? `${p.many} pieces` : `piece ${p.nr} of ${p.total}`} · {p.no}</span></figcaption>
    <Both t={thing(p)} />
    <p className="mt-2 px-0.5 text-lg leading-tight font-bold">{p.name}</p><p className="nums px-0.5"><b>{p.size} mm</b> <span className="text-muted">· {p.code}</span></p>
  </figure>);
const Piece = ({ p }: { p: Row }) => <span className="w-52 min-w-0"><b className="block truncate text-base">{p.name}</b><span className="text-muted">{p.code} · {p.nr}/{p.total} · {p.no} {!!p.demo && <Demo />}</span></span>;
const Work = ({ text }: { text: string }) => <span className="rounded-md bg-lavender px-2 py-1 font-bold">{text}</span>;
function Make({ m, onPrint }: { m: Row; onPrint: (n: number) => void }) {
  const [n, setN] = useState(''); const count = Math.min(200, m.n, Math.max(1, Math.floor(Number(n)) || Math.min(m.n, 200)));
  return (
    <li data-make={m.part} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2.5">
      <Thumb t={thing(m)} className={THUMB} /><span className="w-52 min-w-0"><b className="block truncate text-base">{m.name}</b><span className="text-muted">{m.code} · {m.no} {!!m.demo && <Demo />}</span></span><Work text={m.work} />
      <span className="min-w-0 text-[13px]"><span className="nums block text-sm font-semibold">{m.size}</span><span className="text-muted">{m.material}</span></span>
      <span className="ml-auto flex items-center gap-2"><span className="whitespace-nowrap"><b className="nums text-xl">{m.n}</b> to make</span><input type="number" min={1} max={Math.min(m.n, 200)} value={n} placeholder={String(count)} onChange={(e) => setN(e.target.value)} aria-label={`How many ${m.name}`} className="nums h-10 w-20 rounded-lg border border-line px-2" /><Button kind="primary" onClick={() => { onPrint(count); setN(''); }}><Printer size={16} />Print labels</Button></span>
    </li>);
}
/** The sticker: what is done so far, and only the next machine. */
export function Label({ l }: { l: Row }) {
  return (
    <figure data-label={l.code} className="sticker flex items-stretch gap-3 rounded-lg border-2 border-dusk bg-white p-2.5 print:p-[2.5mm]">
      <div className="flex w-[150px] shrink-0 flex-col items-center justify-between print:w-[43mm]"><img src={qrUrl(l.qr)} alt={`QR of ${l.name}`} className="w-full" /><span className="nums text-[13px] font-bold print:text-[10pt]" data-testid="label-code">{l.code}</span></div>
      <figcaption className="flex min-w-0 flex-1 flex-col">
        <span className="flex justify-between gap-2 text-[13px] font-semibold"><span>{l.order}</span><span className="nums">{l.nr} / {l.total}</span></span>
        <b className="line-clamp-2 text-lg leading-tight">{l.name}</b><span className="truncate text-[12px]">{l.part} · {l.sku}</span><span className="nums text-[12px]">{l.size}</span>
        <span className="mt-1.5 flex flex-wrap gap-x-2 text-[12px] leading-snug">{l.done.map((d: Row, i: number) => <span key={i} className="inline-flex items-center gap-0.5 whitespace-nowrap"><Check size={13} strokeWidth={3} className="text-ok" />{d.name}</span>)}</span>
        <span className="mt-auto rounded-md bg-dusk px-2.5 py-1.5 text-white print:border-2 print:border-black print:bg-white print:text-black"><span className="block text-[11px] leading-none font-semibold">NEXT</span><b className="block text-xl leading-tight uppercase">{l.next.name}</b></span>
      </figcaption>
    </figure>);
}
