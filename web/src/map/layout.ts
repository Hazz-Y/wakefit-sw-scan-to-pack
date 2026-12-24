/** The SW area, measured from the drawing "SW area - current layout" (PDF, 22-12-2026) and checked with "sw-cad-current-layout.pdf". All numbers are in the units of that page. */
export type Box = [x: number, y: number, w: number, h: number];
export type Point = [x: number, y: number];
export const VIEW: Box = [16, 48, 904, 606];

export const COLORS = { in: '#fff3bd', out: '#c5e8c4', conveyor: '#86cf9f', npd: '#cfe0f8', hold: '#ffeb8f', material: '#ffd3a1', office: '#e2d6ee', store: '#cfe0f5', tank: '#f19a94', homag: '#f3b9b5', table: '#ffffff' };
/** Places of the drawing that are not a step of the cutlist. text: \n is a new line. up: the text is turned. */
export const PLACES: { c: keyof typeof COLORS; b: Box; text?: string; size?: number; up?: boolean }[] = [
  { c: 'store', b: [853.3, 56.8, 66.7, 591.5], text: 'WOOD STORE', size: 24, up: true },
  { c: 'npd', b: [24.3, 187.5, 78, 281.8] },
  { c: 'hold', b: [113.3, 405.3, 92, 63.5], text: 'HOLD\nMATERIAL\nSTORAGE AREA', size: 10 },
  { c: 'office', b: [24.3, 470.3, 180, 31], text: '' }, { c: 'table', b: [25.3, 483, 71.8, 14.3], text: 'ELECTRICAL PANEL', size: 5.6 }, { c: 'table', b: [113.3, 476.5, 22.3, 16], text: 'PC\nTABLE', size: 5 },
  { c: 'material', b: [24.3, 504, 175.3, 93], text: 'NPD MATERIAL\nSTORAGE AREA', size: 14 },
  { c: 'tank', b: [737.5, 57.8, 49.8, 48.3], text: 'PRESSURE\nTANK AREA', size: 7.5 },
  { c: 'table', b: [332.3, 90.3, 56.8, 41.3], text: 'SPRAYING\nBOOTH', size: 8 }, { c: 'table', b: [461.3, 90.3, 55.8, 41.3], text: 'SPRAYING\nBOOTH', size: 8 }, { c: 'table', b: [518, 90.5, 56.5, 40.5], text: 'SPRAYING\nBOOTH', size: 8 },
  { c: 'table', b: [393, 66, 25.5, 16.5], text: 'RAW SANDING\nSTATION-1', size: 3.6 }, { c: 'table', b: [435.3, 66.5, 25.5, 15.8], text: 'SEALER SANDING\nSTATION-1', size: 3.4 }, { c: 'table', b: [437.3, 237.5, 25.5, 15.8], text: 'RAW SANDING\nSTATION-1', size: 3.6 },
  { c: 'table', b: [202, 57.5, 26, 7], text: 'JIG STORAGE RACK', size: 3 }, { c: 'table', b: [154, 71.3, 27.5, 8], text: 'BACCI M/C PANEL', size: 3.4 },
  { c: 'in', b: [51, 57.5, 18, 27.5] }, { c: 'in', b: [51, 88.8, 18, 27.5] }, { c: 'in', b: [51, 118.8, 18, 27.5] }, { c: 'out', b: [108, 75.5, 18, 28.5] }, { c: 'out', b: [108, 107.8, 18, 28.3] }, { c: 'out', b: [108, 140.5, 18, 28.5] },
  { c: 'table', b: [83.8, 114, 12.3, 10.5], text: 'ANGLE\nDRILL', size: 3 }, { c: 'table', b: [83.8, 125.5, 12.3, 10.5], text: 'TABLE', size: 3 }, { c: 'table', b: [71.5, 158.8, 24.5, 26.5], text: 'CHAIR\nASSEMBLY\nTABLE', size: 4.2 },
  { c: 'out', b: [257, 176.3, 18, 27.8] }, { c: 'out', b: [276, 176.3, 18, 27.8] }, { c: 'out', b: [295, 176.3, 18, 27.8] },
  { c: 'conveyor', b: [242.3, 218.5, 112.8, 14], text: 'RAW SANDING QC CONVEYOR', size: 5 },
  ...([[241, 'STATION-4'], [275, 'STATION-3'], [305, 'STATION-2'], [338.8, 'STATION-1']] as const).map(([x, t]) => ({ c: 'table' as const, b: [x, 234.3, 16, 25.5] as Box, text: `RAW SANDING\n${t}`, size: 3.2, up: true })),
  { c: 'out', b: [273.5, 266.5, 18.5, 29] }, { c: 'out', b: [303.5, 266.5, 18.5, 29.3] }, { c: 'out', b: [338.3, 266.5, 18.3, 29.3] },
  { c: 'out', b: [546, 207, 16, 16] }, { c: 'out', b: [583, 254.5, 25.5, 19] }, { c: 'out', b: [581.3, 313.5, 25.5, 18] }, { c: 'in', b: [381.5, 343, 25.5, 17] }, { c: 'out', b: [412, 343, 25.5, 17] },
  { c: 'table', b: [377.3, 365.8, 44.8, 50.3], text: 'COSTA-2', size: 7.5 }, { c: 'table', b: [678.3, 462.8, 52.3, 26.8], text: 'COSTA-1', size: 7.5 },
  { c: 'table', b: [647.8, 267, 15.8, 32.8], text: 'VENEER PRESS\nTABLE', size: 3.4, up: true }, { c: 'table', b: [676.3, 256.5, 19.8, 45.3], text: 'VENEER\nPRESS M/C', size: 5.4, up: true }, { c: 'table', b: [712.8, 285, 33.3, 14], text: 'VENEER PRESS\nM/C TABLE', size: 4.2 }, { c: 'table', b: [712.8, 303.5, 33.3, 15.8], text: 'VENEER PRESS\nM/C TABLE', size: 4.2 },
  { c: 'table', b: [671.3, 350.5, 9.3, 14] }, { c: 'table', b: [671.3, 422.5, 9.3, 14.3] },
  { c: 'table', b: [668.5, 549.8, 9.3, 14] }, { c: 'table', b: [668.5, 621.5, 9.3, 14] }, { c: 'table', b: [192.5, 186.75, 26, 39.25] }, { c: 'table', b: [174.5, 199, 18, 7.75] }, { c: 'out', b: [786.5, 594, 25.8, 27.5] },
  { c: 'in', b: [780.5, 442.3, 28.5, 18.5] }, { c: 'in', b: [739.5, 443, 28.8, 18.5] }, { c: 'in', b: [739.5, 471.5, 28.8, 18.5] }, { c: 'in', b: [780.5, 471.5, 28.5, 18.5] },
  ...[406, 425.5, 445, 464.5, 484, 503.5, 523, 542.5, 562.3, 581.8].map((y) => ({ c: 'in' as const, b: [206.3, y, 28, 18.5] as Box })), ...[402.8, 421.8, 441.3, 460.8].map((y) => ({ c: 'in' as const, b: [269.5, y, 28, 18] as Box })),
  ...[269, 290.3, 313, 334, 355.5, 377.8].map((x) => ({ c: 'in' as const, b: [x, 564.3, 18, 28] as Box })), { c: 'in', b: [431.8, 567, 17.8, 28] }, { c: 'in', b: [482, 568, 17.8, 28] }, ...[545, 566, 587, 607.5].map((x) => ({ c: 'in' as const, b: [x, 616.3, 19, 28.3] as Box })),
  { c: 'in', b: [267.3, 495.3, 16, 27.5] }, { c: 'out', b: [267.3, 526.5, 16, 27.5] }, { c: 'table', b: [288, 513, 35.5, 21.8], text: 'DSP', size: 7.5 }, { c: 'table', b: [418.5, 490.3, 24.8, 19], text: 'RIB SAW', size: 5 }, { c: 'out', b: [419.5, 525.5, 14, 27.5] },
  { c: 'homag', b: [438.5, 530, 49.5, 34], text: 'HOMAG BHX\nDRILL TECH-2\nNot part of SW', size: 5 },
  { c: 'conveyor', b: [473.8, 459, 113.7, 20.8] }, { c: 'table', b: [457, 446.8, 15.8, 32.5], text: 'HF BOARD\nTABLE', size: 3.4, up: true }, { c: 'table', b: [516.3, 458, 37, 28.5], text: 'BOARD\nMAKING M/C', size: 5.4 }, { c: 'in', b: [589.5, 457, 19.3, 28] }, { c: 'conveyor', b: [495.5, 499.5, 76.3, 6.5], text: 'GLUE CONVEYOR', size: 4.4 },
];
export const NOTES: { at: Point; text: string; size: number; up?: boolean }[] = [
  { at: [712, 82], text: 'RACK', size: 5, up: true }, { at: [711, 133], text: 'PACKING\nMATERIAL TROLLEY', size: 5 }, { at: [753, 135], text: 'TABLE', size: 5, up: true }, { at: [796, 131], text: 'TABLE', size: 5, up: true }, { at: [796, 155], text: 'FILE RACK', size: 5, up: true },
  { at: [783, 314], text: 'VENEER PRESS\nSTORAGE RACK', size: 4.2 }, { at: [343, 533], text: 'MOVABLE\nPALLET', size: 4.2 }, { at: [304, 551], text: 'MOVABLE\nPALLET', size: 4.2 }, { at: [172, 483], text: 'OFFICE AREA', size: 6.4 }, { at: [63.3, 228], text: 'NPD / PILOT\nMATERIAL\nSTORAGE AREA', size: 10 },
];

/** Gangway outlines. The first one goes around the block with the sanding and miter saw. */
export const GANGWAYS = [
  'M368 184.25H622.25V204.75H509.75V337H491.75V341.75H380.5L354.5 396.75H102.75V376.5H349L368 343ZM397.25 204.75V319.25H491.75V204.75Z',
  'M623.25 190H643.5V563.25H533.25V626.25H25V599.25H236.5V400.25H264.5V599.25H506.25V537.25H623.25Z',
  'M821 57H843.75V645H821V547.5H643.5V518.25H821Z',
  'M643.5 325.5H821V348.5H643.5Z',
];
export const GANGWAY_NAMES: { at: Point; up?: boolean }[] = [{ at: [436, 194.5] }, { at: [224, 386.6] }, { at: [388, 613] }, { at: [250.5, 540], up: true }, { at: [633.4, 440], up: true }, { at: [730, 533] }, { at: [730, 337] }, { at: [832.4, 300], up: true }];

/** Where pieces walk: gangway middle lines, and short free aisles from a gangway to machines that are not next to one. */
const N: Record<string, Point> = {
  a: [383, 194], b: [501, 194], c: [633, 194], d: [501, 329], e: [383, 330], f: [352, 386], g: [250, 386], h: [198, 386], i: [131, 386], j: [250, 612], k: [30, 612], l: [520, 612], m: [520, 550], n: [633, 550], o: [633, 533], p: [832, 533], q: [832, 62], r: [832, 640],
  packTop: [624, 142], packLow: [624, 194], bacci: [154, 226], back: [198, 262], tap: [131, 300], store: [853, 533], lathe: [832, 262], s: [633, 337], t: [832, 337],
};
const LINKS = ['a-b', 'b-packLow', 'packLow-c', 'packLow-packTop', 'b-d', 'd-e', 'a-e', 'e-f', 'f-g', 'g-h', 'h-i', 'g-j', 'j-k', 'j-l', 'l-m', 'm-n', 'n-o', 'c-s', 's-o', 's-t', 'o-p', 'p-t', 't-lathe', 'lathe-q', 'p-r', 'p-store', 'h-back', 'back-bacci', 'i-tap'].map((l) => l.split('-') as [string, string]);
export const STORE: Point = [868, 533];

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** The nearest point on any walkway. */
function onto(p: Point) {
  let best = { d: Infinity, at: p, link: LINKS[0] };
  for (const link of LINKS) {
    const [a, b] = [N[link[0]], N[link[1]]], dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    const at: Point = [a[0] + t * dx, a[1] + t * dy]; const d = dist(p, at); if (d < best.d) best = { d, at, link };
  }
  return best;
}
/** The shortest way along the walkways between two places. */
export function way(from: Point, to: Point): Point[] {
  const s = onto(from), e = onto(to); if (s.link === e.link) return [from, s.at, e.at, to];
  const at = (k: string): Point => (k === 'S' ? s.at : k === 'E' ? e.at : N[k]); const links: [string, string][] = [...LINKS, ['S', s.link[0]], ['S', s.link[1]], ['E', e.link[0]], ['E', e.link[1]]];
  const cost: Record<string, number> = { S: 0 }, prev: Record<string, string> = {}, open = new Set(['S']);
  while (open.size) {
    const k = [...open].reduce((a, b) => (cost[a] <= cost[b] ? a : b)); open.delete(k); if (k === 'E') break;
    for (const [a, b] of links) { const o = a === k ? b : b === k ? a : null; if (!o) continue; const c = cost[k] + dist(at(k), at(o)); if (c < (cost[o] ?? Infinity)) { cost[o] = c; prev[o] = k; open.add(o); } }
  }
  const out: Point[] = [to]; for (let k: string | undefined = 'E'; k; k = prev[k]) out.unshift(at(k)); return [from, ...out];
}

/**
 * The machine areas of the cutlist. boxes: the machines on the drawing. queue: where pieces wait. on: where pieces lie while they are worked on.
 * chip: the place of the name and counts. table: how high pieces lie on the machine, for the 3D map.
 */
export interface Spot { short: string; boxes: Box[]; text?: { at: Point; text: string; size: number; up?: boolean }[]; queue: Box[]; on: Box[]; chip: Point; table?: number; unsure?: boolean }
const tables = [305, 312.5, 325.8, 339.8, 353.5, 367.8].map((y): Box => [110.3, y, 13.8, 6.5]); const benches = [339.8, 304.5, 273.8, 234.3, 203];
export const SPOTS: Record<string, Spot> = {
  KDT: { short: 'KDT', boxes: [[509.5, 239, 34.3, 83]], text: [{ at: [536, 281], text: 'KDT-2', size: 9, up: true }], queue: [[529, 337.5, 28.3, 18], [558.8, 337.5, 28.3, 18], [588, 337.5, 28, 18]], on: [[511, 244, 17, 72]], chip: [540, 366] },
  ROVER: { short: 'Rover', boxes: [[453.5, 380, 131.3, 58]], text: [{ at: [519, 400], text: 'ROVER', size: 14 }], queue: [[585.8, 380, 19, 28], [585.8, 409.3, 19, 28]], on: [[470, 414, 98, 18]], chip: [478, 380] },
  BACCI: { short: 'Bacci', boxes: [[138.5, 86, 44.5, 116.8], [210.5, 104.5, 51.3, 58]], text: [{ at: [153, 136], text: 'BACCI ROTARY\nCOPY SHAPER', size: 7, up: true }, { at: [236, 121], text: 'BACCI\nMASTER M/C', size: 7 }], queue: [[144.8, 189.5, 19.3, 29.3], [126, 205, 17, 26]], on: [[170, 96, 9, 84], [216, 140, 40, 16]], chip: [196, 84] },
  MORT: { short: 'Mortiser', boxes: [[556, 280.5, 47.3, 19.8]], text: [{ at: [572, 290], text: 'CNC\nMORTISER-2', size: 5 }], queue: [[550.8, 313.5, 25.5, 18]], on: [[586, 282, 17, 17]], chip: [598, 307] },
  TENON: { short: 'Tenon', boxes: [[403, 432.8, 17.5, 21.3]], text: [{ at: [411.8, 443], text: 'TENON\nM/C', size: 3.4 }], queue: [[384, 434, 17, 20]], on: [[404, 445, 16, 9]], chip: [428, 465] },
  PS: { short: 'Panel Saw', boxes: [[352.5, 458.8, 40.8, 46], [352.5, 509.3, 48, 48.3]], text: [{ at: [373, 470], text: 'PANEL SAW', size: 6.4 }, { at: [376, 521], text: 'PANEL SAW', size: 7 }], queue: [[401.5, 525.5, 14, 27.8]], on: [[358, 532, 36, 20], [358, 478, 30, 20]], chip: [372, 507] },
  DMS: { short: 'Miter Saw', boxes: [[477.5, 278.3, 12, 15.3], [482, 257, 3, 21]], text: [{ at: [483.5, 286], text: 'D. MITER\nSAW', size: 2.6 }], queue: [[438.5, 284.5, 19, 28], [410, 284.5, 19, 28], [410, 256, 19, 27.5]], on: [[461, 278, 15, 16]], chip: [448, 268] },
  BEAM: { short: 'Beam Saw', boxes: [[671.3, 366.3, 116.8, 55.5], [671.3, 564.3, 112.8, 56.3]], text: [{ at: [735, 400], text: 'SELCO BEAM\nSAW-1', size: 10 }, { at: [733, 592], text: 'SELCO BEAM\nSAW-2', size: 10 }], queue: [[790.5, 362.3, 19.3, 28], [790.5, 394.3, 19, 28], [786.5, 562, 25.8, 27.5]], on: [[651, 370, 18, 48], [651, 568, 18, 48]], chip: [733, 376] },
  LATHE: { short: 'Lathe', boxes: [[713, 232, 16, 40], [793, 248, 14, 40]], text: [{ at: [721, 252], text: 'LATHE M/C', size: 5.4, up: true }, { at: [803, 268], text: 'LATHE M/C', size: 5.4, up: true }], queue: [[748, 247, 36, 26]], on: [[794, 251, 8, 34], [730, 235, 9, 34]], chip: [765, 236] },
  SM: { short: 'Spindle', boxes: [[358.8, 420.8, 9.5, 23.3]], text: [{ at: [363.6, 432.5], text: 'SPINDLE\nMOULDER', size: 3, up: true }], queue: [[320.8, 401.3, 28, 17.8], [320.8, 420.3, 28, 17.8], [320.8, 439.3, 28, 17.8]], on: [[350, 421, 8.5, 23]], chip: [350, 393] },
  PR: { short: 'Pin Router', boxes: [[514, 216.8, 10.3, 18.5]], text: [{ at: [519.2, 226], text: 'PIN\nROUTER-2', size: 3, up: true }], queue: [[527, 207, 16, 16]], on: [[525, 225, 10, 10]], chip: [556, 199] },
  HR: { short: 'Hand Router', boxes: tables, queue: [[125.5, 303, 9, 72], [135, 330, 9, 45]], on: tables, chip: [68, 340] },
  VTAP: { short: 'V Tap', boxes: [[111.8, 282.5, 13.3, 7.3], [134.5, 282.5, 13.3, 7.3]], text: [{ at: [118.4, 287], text: 'V TAP', size: 3.2 }, { at: [141.1, 287], text: 'V TAP', size: 3.2 }], queue: [[111, 291, 38, 9]], on: [[111, 273.5, 38, 9]], chip: [68, 284] },
  PADE: { short: 'Pade', boxes: [[149.8, 296, 23.3, 9], [149.8, 317.8, 23.3, 9]], text: [{ at: [161.4, 301], text: 'PADE M/C', size: 4 }, { at: [161.4, 323], text: 'PADE M/C', size: 4 }], queue: [[149.8, 306.5, 23.3, 10]], on: [[174, 296, 9, 31]], chip: [172, 284] },
  EDGE: { short: 'Edge Band', boxes: [[552.5, 228.5, 70.3, 14.5]], text: [{ at: [587.6, 236], text: 'EDGE BENDING M/C', size: 6 }], queue: [[552.5, 254.5, 25.8, 19]], on: [[554, 244, 66, 8]], chip: [592, 224] },
  HS: { short: 'Hand Saw', boxes: [[172, 335, 22, 20]], text: [{ at: [183, 342], text: 'HAND SAW\nplace to\nconfirm', size: 3.6 }], queue: [[172, 356, 22, 17]], on: [[173, 346, 20, 9]], chip: [146, 382], unsure: true },
  SA: { short: 'Sub Assembly', boxes: benches.map((x): Box => [x, 300.3, 16, 32.8]), text: benches.map((x, i) => ({ at: [x + 4.5, 316.5] as Point, text: `SUB ASSY-${i + 1}`, size: 4.4, up: true })), queue: [[338.8, 335.8, 18, 27.5], [303.3, 335.8, 18, 27.5], [273.3, 335.8, 18, 27.5], [233.3, 335.8, 18, 27.5], [201.5, 336.3, 18, 27.5]], on: benches.map((x): Box => [x + 7.5, 302, 8, 29]), chip: [308, 372] },
  PACK: { short: 'Packing Line', boxes: [[629.5, 168, 113, 15.3]], text: [{ at: [686, 176.5], text: 'PACKING CONVEYOR', size: 5.4 }], queue: [[647.3, 132.8, 28.8, 18], [675.3, 98, 28.8, 18]], on: [[745.3, 167.5, 28, 18], [775, 167.5, 28, 18]], chip: [686, 159] },
};
/** The way a finished piece takes over the packing conveyor. */
export const CONVEYOR: Point[] = [[634, 176], [740, 176]];

/** The whole way of one piece: from the wood store over its machines to the packing line. Each leg ends at a stop. */
export function route(steps: { station: string; state: string }[]) {
  const stops = steps.map((r) => { const [x, y, w, h] = SPOTS[r.station].queue[0]; return { at: [x + w / 2, y + h / 2] as Point, state: r.state }; }); const here = Math.max(0, steps.findIndex((r) => r.state === 'WAIT' || r.state === 'WORK'));
  return { stops, legs: stops.map((s, i) => ({ points: way(i ? stops[i - 1].at : STORE, s.at), done: i <= here || s.state === 'DONE' })) };
}

/** Rest places for pieces, side by side in the boxes. Later boxes fill after the first ones, unless spread is on. */
export function slots(boxes: Box[], pitch: number, spread: boolean): Point[] {
  const per = boxes.map(([x, y, w, h]) => {
    const cols = Math.max(1, Math.floor((w + 0.8) / pitch)), rows = Math.max(1, Math.floor((h + 0.8) / pitch)); const dx = w / cols, dy = h / rows;
    return Array.from({ length: cols * rows }, (_, i): Point => [x + dx * (i % cols) + dx / 2, y + dy * Math.floor(i / cols) + dy / 2]);
  });
  if (!spread) return per.flat();
  return Array.from({ length: Math.max(...per.map((p) => p.length)) }, (_, i) => per.flatMap((p) => (p[i] ? [p[i]] : []))).flat();
}
