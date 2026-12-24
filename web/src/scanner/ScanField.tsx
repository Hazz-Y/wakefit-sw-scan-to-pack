import { useEffect, useRef, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { ScanDecoder, SILENCE_MS } from './decoder';

let audio: AudioContext | null = null;
export function beep(ok: boolean) {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = ok ? 1250 : 240; o.type = ok ? 'sine' : 'square'; g.gain.value = 0.06;
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + (ok ? 0.09 : 0.32));
  } catch { /* sound is optional */ }
}
const typingElsewhere = (self: HTMLElement | null) => {
  const a = document.activeElement as HTMLElement | null;
  return !!a && a !== self && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) && !['checkbox', 'radio'].includes((a as HTMLInputElement).type);
};
const dialogOpen = () => !!document.querySelector('[role=dialog]:not([data-scan-through])');

/** Always listening while the screen is open. Scans are handled one after another, in order. */
export function ScanField({ label, onScan }: { label: string; onScan: (code: string) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [decoder] = useState(() => new ScanDecoder());
  const [focused, setFocused] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const queue = useRef(Promise.resolve());
  const handler = useRef(onScan); handler.current = onScan;

  const complete = () => {
    clearTimeout(timer.current);
    const el = input.current; if (!el) return;
    const code = decoder.finish(el.value, performance.now()); el.value = '';
    if (code) queue.current = queue.current.then(() => handler.current(code)).then(() => { window.dispatchEvent(new Event('scan-done')); });
  };
  useEffect(() => {
    let pointer = true;
    const refocus = () => { if (!typingElsewhere(input.current) && !dialogOpen()) input.current?.focus({ preventScroll: true }); };
    const down = () => { pointer = true; };
    const up = () => { setTimeout(() => { if (pointer) refocus(); }, 120); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Tab') pointer = false; // someone is moving by keyboard: do not pull the focus back
      if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && document.activeElement !== input.current && !typingElsewhere(input.current) && !dialogOpen()) {
        input.current?.focus({ preventScroll: true }); decoder.key(e.timeStamp);
      }
    };
    refocus();
    window.addEventListener('pointerdown', down); window.addEventListener('pointerup', up); window.addEventListener('focus', refocus); window.addEventListener('keydown', key, true);
    const poll = setInterval(() => { if (pointer && document.hasFocus()) refocus(); }, 1500);
    return () => { clearTimeout(timer.current); clearInterval(poll); window.removeEventListener('pointerdown', down); window.removeEventListener('pointerup', up); window.removeEventListener('focus', refocus); window.removeEventListener('keydown', key, true); };
  }, []);

  return (
    <div>
      <label htmlFor="scan-field" className="mb-2 block text-xl font-bold">{label}</label>
      <div className={`flex h-14 items-center gap-3 rounded-lg border-2 bg-white px-3 ${focused ? 'border-dusk' : 'border-line'}`}>
        <ScanLine className={focused ? 'text-dusk' : 'text-idle'} size={26} aria-hidden />
        <input id="scan-field" ref={input} autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder={focused ? 'Ready to scan' : 'Click here to scan'}
          className="min-w-0 flex-1 bg-transparent text-lg font-medium outline-none placeholder:font-normal placeholder:text-idle"
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPaste={() => decoder.paste()}
          onKeyDown={(e) => {
            if (decoder.ends(e.key)) { e.preventDefault(); complete(); return; }
            if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) decoder.key(e.timeStamp);
          }}
          onInput={() => {
            clearTimeout(timer.current);
            if (!input.current?.value) { decoder.reset(); return; }
            timer.current = setTimeout(() => { if (decoder.isScan()) complete(); }, SILENCE_MS);
          }} />
      </div>
    </div>);
}
