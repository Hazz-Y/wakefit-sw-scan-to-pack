/**
 * Reads products from the Universal Cutlist Excel (tab "Ideal format") into server/products.json.
 *   node tools/products.ts "Universal Cutlist SW updated.xlsx"          the example SKUs below
 *   node tools/products.ts "Universal Cutlist SW updated.xlsx" --all    every SKU that can be read without a doubt
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readRoute, type Step } from '../server/stations.ts';

process.env.DB_PATH = ':memory:';
const { readXlsx } = await import('../server/xlsx.ts');

const EXAMPLES = ['Unis (Cobbler) 4S DT-R1', 'Arixa(Snupin) 6 Seater DT-R0', 'Melora (Peaberry) Coffee Table_R2', 'Lattera ( Celestium)- CT_D0', 'Ferris (Nisha) BST-R0-Veneer', 'Syrma (Amaris) King HYD Bed_D0'];
const [file, all] = process.argv.slice(2); if (!file) { console.log('Give the Excel file.'); process.exit(1); }

const flat = (t?: string) => (t ?? '').replace(/\s+/g, ' ').trim();
const num = (t?: string) => { const n = Number(flat(t)); return flat(t) && Number.isFinite(n) ? n : null; };
const book = readXlsx(readFileSync(file)); const [head, ...rows] = book.rows('Ideal format');
const title = (c: string, want: string) => { if (flat(head.cells[c]).toLowerCase() !== want) throw new Error(`Column ${c} should be "${want}", it is "${flat(head.cells[c])}".`); };
for (const [c, t] of Object.entries({ C: 'sku name', E: 'component name', F: 'parent/child', H: 'raw material', N: 'input length(mm)', O: 'input width(mm)', P: 'input thickness(mm)', R: 'qty per sku', Z: 'machine sequence m1', AA: 'machine sequence m2', AB: 'machine sequence m3', BB: 'wood shop' })) title(c, t);

interface Part { code: string; name: string; material: string; size: string; qty: number; route: Step[] }
const skus = new Map<string, { parts: Part[]; problems: string[] }>();
for (const { no, cells: c } of rows) {
  const sku = flat(c.C); if (!sku || flat(c.F) !== 'Child' || flat(c.BB) !== 'WS') continue; // wood shop parts only, no hardware
  const s = skus.get(sku) ?? { parts: [], problems: [] }; skus.set(sku, s);
  const code = flat(c.G).split(' ').pop()!.toUpperCase(), qty = num(c.R), { steps, unknown } = readRoute([c.Z, c.AA, c.AB]);
  if (!qty || !Number.isInteger(qty)) s.problems.push(`row ${no}: no quantity`);
  if (unknown.length) s.problems.push(`row ${no}: unknown machine code ${unknown.join(', ')}`);
  if (!steps.length) s.problems.push(`row ${no}: no machine sequence`);
  if (s.parts.some((p) => p.code === code)) s.problems.push(`row ${no}: part ${code} is there twice`);
  s.parts.push({ code, name: flat(c.E), material: flat(c.H), size: [c.N, c.O, c.P].map((x) => num(x) ?? '?').join(' × '), qty: qty ?? 0, route: steps });
}
const wanted = all === '--all' ? [...skus.keys()] : EXAMPLES; const out = []; let left = 0;
for (const sku of wanted) {
  const s = skus.get(sku); if (!s) throw new Error(`"${sku}" is not in the file.`);
  if (s.problems.length) { left++; console.log(`LEFT OUT ${sku}: ${s.problems.slice(0, 3).join('; ')}`); continue; }
  out.push({ sku, parts: s.parts }); if (!all) console.log(`${sku}: ${s.parts.length} parts, ${s.parts.reduce((a, p) => a + p.qty, 0)} pieces`);
}
writeFileSync(join(import.meta.dirname, '..', 'server', 'products.json'), `${JSON.stringify(out, null, 1)}\n`);
console.log(`${out.length} products written, ${left} left out.`);
