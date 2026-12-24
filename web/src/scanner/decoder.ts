/**
 * A USB barcode scanner types like a very fast keyboard. This tells a scan from hand typing by the time between keys,
 * and decides when a code is complete: Enter, Tab, or a short silence, whichever the scanner sends.
 */
export const SILENCE_MS = 300;
const REPEAT_MS = 500, MAX_GAP_MS = 50;

export class ScanDecoder {
  private times: number[] = [];
  private pasted = false;
  private last = { code: '', at: -Infinity };
  key(at: number) { this.times.push(at); }
  paste() { this.pasted = true; }
  reset() { this.times = []; this.pasted = false; }
  isScan() {
    const t = this.times;
    return !this.pasted && t.length >= 4 && (t[t.length - 1] - t[0]) / (t.length - 1) <= MAX_GAP_MS;
  }
  /** Tab ends a scan, but by hand it still moves to the next control. */
  ends(key: string) { return key === 'Enter' || (key === 'Tab' && this.isScan()); }
  finish(raw: string, now: number): string | null {
    const scan = this.isScan(), began = this.times[0] ?? now;
    this.reset();
    const code = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!code) return null;
    if (scan && code === this.last.code && began - this.last.at < REPEAT_MS) return null; // the scanner read it twice
    if (scan) this.last = { code, at: now };
    return code;
  }
}
