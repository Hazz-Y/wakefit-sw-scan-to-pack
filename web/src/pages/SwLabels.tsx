import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { printPage, qrUrl, useApi, type Row } from '../lib/api';
import { Button, Problem } from '../ui';

/** Batch stickers: the QR holds exactly the text of the Excel's Print sheet, so it equals the sticker of the Google Sheet. */
export function SwLabels() {
  const { data: sw, error } = useApi<Row>('/sw'); const [job, setJob] = useState(''); const { data: box } = useApi<Row>(job ? `/sw/box?job=${job}` : null);
  if (!sw) return error ? <Problem>{error}</Problem> : <p className="text-muted">Loading</p>;
  const items = box && [...box.items].sort((a: Row, b: Row) => a.id - b.id);
  return <>
    <div className="no-print mb-6 flex flex-wrap items-center gap-4">
      <Link to="/sw" className="inline-flex items-center gap-2 font-semibold text-dusk"><ArrowLeft size={18} />Back</Link><h1 className="text-xl font-bold">Print stickers, batch {sw.batch}</h1>
      <button type="button" aria-pressed={!job} onClick={() => setJob('')} className={`h-10 rounded-lg px-4 font-semibold ${!job ? 'bg-dusk text-white' : 'border border-line bg-white hover:bg-lavender'}`}>JO labels (one per box)</button>
      <label className="font-medium">Piece stickers of JO<select value={job} onChange={(e) => setJob(e.target.value)} className="ml-2 h-10 max-w-full rounded-lg border border-line bg-white px-3"><option value="">Choose</option>{sw.orders.map((o: Row) => <option key={o.job} value={o.job}>{o.job} · {o.description || o.sku} ({o.total})</option>)}</select></label>
      <Button kind="primary" disabled={!!job && !items} onClick={printPage}><Printer size={18} />Print</Button>
    </div>
    <section className="sheet mb-8">
      <h2 className="mb-2 text-base font-bold">{job ? `JO ${job} · ${box?.description || box?.sku || ''}` : `SW Batch ${sw.batch} · JO labels`}</h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3 print:grid-cols-5 print:gap-2 print:px-1">
        {job ? items?.map((p: Row) => <Label key={p.id} code={p.raw} title={`${p.name} (${p.piece}/${p.pieces})`} />) : sw.orders.map((o: Row) => <Label key={o.job} code={o.job} title={o.description || o.sku} box />)}
      </div>
    </section></>;
}
const Label = ({ code, title, box = false }: { code: string; title: string; box?: boolean }) => (
  <figure data-label={code} className={`break-inside-avoid rounded-lg border-2 bg-white p-2 text-center ${box ? 'border-dusk' : 'border-line'}`}>
    <img src={qrUrl(code)} alt={`QR ${code}`} className="mx-auto size-32 print:size-28" /><figcaption><b className="block leading-tight print:text-[11px]">{title}</b><span className="block text-xs leading-tight break-all print:text-[10px]">{code}</span></figcaption>
  </figure>);
