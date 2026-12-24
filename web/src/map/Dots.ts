/** The pieces on the flat map. They are moved directly on the page, not through React, so hundreds of them stay smooth. */
import { Walk, type Dot, type MapPiece } from './Walk';

type SvgDot = Dot & { el: SVGCircleElement };
const NS = 'http://www.w3.org/2000/svg', R = 3.7;

export class Dots extends Walk<SvgDot> {
  private frame = 0; private g: SVGGElement;
  constructor(g: SVGGElement) { super(); this.g = g; }
  stop() { cancelAnimationFrame(this.frame); this.g.replaceChildren(); this.clear(); }

  protected create(d: Dot): SvgDot { const el = document.createElementNS(NS, 'circle'); el.setAttribute('r', String(R)); el.dataset.dot = String(d.piece.id); this.g.append(el); return { ...d, el }; }
  protected moved(d: SvgDot) { d.el.setAttribute('cx', d.at[0].toFixed(1)); d.el.setAttribute('cy', d.at[1].toFixed(1)); if (d.bye !== undefined) d.el.style.opacity = d.left.toFixed(2); }
  protected gone(d: SvgDot) { d.el.remove(); }
  protected lost(d: SvgDot) { d.el.setAttribute('class', 'dot dot-lost'); }

  update(pieces: MapPiece[], color: (order: number) => string, travel: number, only: number | null, chosen: number | null) {
    this.sync(pieces, travel);
    for (const d of this.dots.values()) { if (d.bye !== undefined) continue; const p = d.piece; d.el.style.opacity = only !== null && p.o !== only ? '0.12' : '1'; d.el.setAttribute('fill', color(p.o)); d.el.setAttribute('class', `dot ${p.st === 'WORK' ? 'dot-work' : ''} ${p.id === chosen ? 'dot-chosen' : ''}`); }
    cancelAnimationFrame(this.frame); this.frame = requestAnimationFrame(this.tick);
  }
  private tick = (now: number) => { if (this.step(now)) this.frame = requestAnimationFrame(this.tick); };
}
