import { inflateRawSync } from 'node:zlib';
import { AppError } from './db.ts';

export interface SheetRow { no: number; cells: Record<string, string> }
const MAX = 300 * 1024 * 1024; // one unpacked tab
const plain = (s: string) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => hex || dec ? String.fromCodePoint(parseInt(hex ?? dec, hex ? 16 : 10)) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[name] ?? all);
const texts = (xml: string) => plain([...xml.matchAll(/<t(?: [^>]*)?>(.*?)<\/t>/gs)].map((m) => m[1]).join(''));

/** Reads the text of the cells of an .xlsx file. Only the tabs asked for are unpacked. */
export function readXlsx(b: Buffer) {
  try {
    let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
    if (e < 0) throw new Error('not a zip');
    const files = new Map<string, () => string>();
    for (let i = b.readUInt16LE(e + 10), p = b.readUInt32LE(e + 16); i--;) {
      const packed = b.readUInt16LE(p + 10), size = b.readUInt32LE(p + 20), n = b.readUInt16LE(p + 28), at = b.readUInt32LE(p + 42);
      files.set(b.toString('utf8', p + 46, p + 46 + n), () => { const s = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28); const d = b.subarray(s, s + size); return (packed ? inflateRawSync(d, { maxOutputLength: MAX }) : d).toString('utf8'); });
      p += 46 + n + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
    }
    const attr = (tag: string, a: string) => plain(new RegExp(`\\b${a}="([^"]*)"`).exec(tag)?.[1] ?? '');
    const target = new Map((files.get('xl/_rels/workbook.xml.rels')!().match(/<Relationship [^>]*>/g) ?? []).map((t) => [attr(t, 'Id'), attr(t, 'Target')]));
    const sheets = new Map((files.get('xl/workbook.xml')!().match(/<sheet [^>]*>/g) ?? []).map((t) => { const f = target.get(attr(t, 'r:id'))!; return [attr(t, 'name').trim(), f.startsWith('/') ? f.slice(1) : `xl/${f}`]; }));
    const shared = [...(files.get('xl/sharedStrings.xml')?.() ?? '').matchAll(/<si>(.*?)<\/si>|<si\/>/gs)].map((m) => texts(m[1] ?? ''));
    const rows = (name: string): SheetRow[] => {
      const out: SheetRow[] = [];
      for (const r of guard(() => files.get(sheets.get(name)!)!()).matchAll(/<row [^>]*?\br="(\d+)"[^>]*?(?<!\/)>(.*?)<\/row>/gs)) {
        const cells: Record<string, string> = {};
        for (const c of r[2].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
          const v = /<v>(.*?)<\/v>/s.exec(c[3] ?? '')?.[1];
          const t = c[2].includes('t="inlineStr"') ? texts(c[3] ?? '') : v === undefined ? '' : c[2].includes('t="s"') ? shared[Number(v)] ?? '' : plain(v);
          if (t.trim()) cells[c[1]] = t;
        }
        out.push({ no: Number(r[1]), cells });
      }
      return out;
    };
    return { names: [...sheets.keys()], rows };
  } catch { throw bad(); }
}
const bad = () => new AppError('This is not a readable .xlsx file.');
const guard = <T>(fn: () => T): T => { try { return fn(); } catch { throw bad(); } };