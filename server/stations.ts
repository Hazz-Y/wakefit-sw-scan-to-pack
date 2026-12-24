/** The machine areas of the SW shop, and how the machine codes of the cutlist map to them. */
export interface Station { id: string; name: string; codes: string }
export const STATIONS: Station[] = [
  { id: 'KDT', name: 'KDT', codes: 'K' },
  { id: 'ROVER', name: 'Rover', codes: 'R' },
  { id: 'BACCI', name: 'Bacci', codes: 'Bacci' },
  { id: 'MORT', name: 'Mortiser', codes: 'M' },
  { id: 'TENON', name: 'Tenon', codes: 'M.Tenon, M.T' },
  { id: 'PS', name: 'Panel Saw', codes: 'PS' },
  { id: 'DMS', name: 'Double Miter Saw', codes: 'DMS, Miter SAW' },
  { id: 'BEAM', name: 'Beam Saw', codes: 'Beam Saw' },
  { id: 'LATHE', name: 'Lathe', codes: 'Lathe' },
  { id: 'SM', name: 'Spindle Moulder', codes: 'SM, SMT' },
  { id: 'PR', name: 'Pin Router', codes: 'PR' },
  { id: 'HR', name: 'Hand Router', codes: 'HR, RR (with the bit, like RR60)' },
  { id: 'VTAP', name: 'V Tap', codes: 'VT, VT-BBS, VTAP' },
  { id: 'PADE', name: 'Pade', codes: 'Pade' },
  { id: 'EDGE', name: 'Edge Banding', codes: 'M EB' },
  { id: 'HS', name: 'Hand Saw', codes: 'HS' },
  { id: 'SA', name: 'Sub Assembly', codes: 'SA' },
  { id: 'PACK', name: 'Packing Line', codes: '' },
];
export const station = (id: string) => STATIONS.find((s) => s.id === id);

// First match wins, so the longer codes come before the one-letter ones.
const CODES: [RegExp, string][] = [
  [/^M\.?\s*TENON$|^M\.?\s*T$/, 'TENON'],
  [/^M\.?\s*EB$/, 'EDGE'],
  [/^BACCI$/, 'BACCI'],
  [/^(BEAM|BAND)[\s.]*SAW$/, 'BEAM'], // the cutlist says "Band Saw", but the machine is the Selco beam saw
  [/^(D\.?\s*M\.?\s*S\.?|DSM|DOUBLE\s*MITER\s*SAW|MITER\s*SAW)$/, 'DMS'],
  [/^LATHE$/, 'LATHE'],
  [/^PAA?DE$/, 'PADE'],
  [/^(V\.?\s*Y?TAP|V\.?\s*TAB|VT)(?![A-Z])/, 'VTAP'],
  [/^SM(T|(?![A-Z]))/, 'SM'],
  [/^(H\.?\s*S\.?(\s*\(HAND SAW\))?|HAND SAW)$/, 'HS'],
  [/^(H\.?\s*R|RR)(?![A-LN-QS-Z]{3})/, 'HR'], // HR R9, HR-C12, HRC8X8, RR60, RR 60
  [/^P\.?\s*R\.?$/, 'PR'],
  [/^PS\b/, 'PS'],
  [/^S\.?\s*A\.?$/, 'SA'],
  [/^K$/, 'KDT'],
  [/^R(OVER)?$/, 'ROVER'],
  [/^M$/, 'MORT'],
];
export interface Step { station: string; work: string }

/**
 * The route of one part from its M1, M2, M3 cells. A cell can hold two machines ("HR R9/SA").
 * Two works on the same machine one after the other are one visit. unknown: codes that are not in the glossary.
 */
export function readRoute(cells: (string | undefined)[]): { steps: Step[]; unknown: string[] } {
  const steps: Step[] = [], unknown: string[] = [];
  for (const cell of cells) {
    const text = (cell ?? '').replace(/\s+/g, ' ').trim(); if (!text) continue;
    for (const raw of text.split(/\/(?!\d)/)) { // the slash in "VT-CRH 110/125" is not a new machine
      const work = raw.trim().replace(/^BAND([\s.]*SAW)$/i, 'Beam$1'); if (!work) continue;
      const code = work.toUpperCase().replace(/^\((.*)\)$/, '$1').trim(); const id = CODES.find(([r]) => r.test(code))?.[1];
      if (!id) { unknown.push(work); continue; }
      const last = steps.at(-1);
      if (last?.station === id) { if (last.work !== work) last.work += ` + ${work}`; } else steps.push({ station: id, work });
    }
  }
  return { steps, unknown };
}
