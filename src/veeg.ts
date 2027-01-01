import { useEffect, type RefObject } from 'react';

type Opt = { /** Mag dit ook op en neer, zoals bij de maand? */ staand: () => boolean; stap: (dir: 1 | -1) => void };
/** Door de agenda vegen met een vinger, of scrollen met een trackpad of muiswiel. Het beeld beweegt mee; ver genoeg is één stap. */
export const useVeeg = (ref: RefObject<HTMLElement | null>, o: Opt) => useEffect(() => {
  const el = ref.current!;
  const toon = (x: number, y: number) => { el.classList.add('veegt'); el.style.setProperty('--vx', `${x}px`); el.style.setProperty('--vy', `${y}px`); };
  const los = () => { el.classList.remove('veegt'); el.style.setProperty('--vx', '0px'); el.style.setProperty('--vy', '0px'); };
  const klaar = (d: number, op: boolean) => { los(); el.classList.toggle('op', op); o.stap(d > 0 ? 1 : -1); };

  // ---- Vinger
  let t0: { x: number; y: number; at: number; as: 'x' | 'y' | 'niet' | null } | null = null;
  const start = (e: TouchEvent) => { if (t0 && t0.as !== 'niet') los(); t0 = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp, as: null } : null; };
  const move = (e: TouchEvent) => {
    if (!t0) return;
    // Een blokje dat je vasthoudt gaat voor.
    if (document.body.classList.contains('dragging')) { if (t0.as === 'x' || t0.as === 'y') los(); t0 = null; return; }
    const dx = e.touches[0].clientX - t0.x, dy = e.touches[0].clientY - t0.y;
    if (!t0.as) { if (Math.hypot(dx, dy) < 10) return; t0.as = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : o.staand() ? 'y' : 'niet'; }
    if (t0.as === 'niet') return;
    if (e.cancelable) e.preventDefault();
    toon(t0.as === 'x' ? dx : 0, t0.as === 'y' ? dy : 0);
  };
  const end = (e: TouchEvent) => {
    const t = t0; t0 = null; if (!t || !t.as || t.as === 'niet') return;
    const c = e.changedTouches[0], d = t.as === 'x' ? c.clientX - t.x : c.clientY - t.y, snel = Math.abs(d) / Math.max(1, e.timeStamp - t.at) > .4;
    if (e.type === 'touchend' && (Math.abs(d) > 70 || (snel && Math.abs(d) > 24))) klaar(-d, t.as === 'y'); else los();
  };

  // ---- Trackpad en muiswiel. Een trackpad rolt na; wat na een stap nog binnenkomt telt niet mee.
  let som = 0, op = false, dicht = false, sinds = 0, rust = 0;
  const wiel = (e: WheelEvent) => {
    if (e.ctrlKey || document.body.classList.contains('dragging')) return;
    const k = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1, dx = (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * k, dy = e.shiftKey ? 0 : e.deltaY * k, hor = Math.abs(dx) > Math.abs(dy);
    if (!hor && !o.staand()) return;
    e.preventDefault();
    const d = hor ? dx : dy;
    clearTimeout(rust); rust = window.setTimeout(() => { if (som && !dicht) los(); som = 0; dicht = false; }, 140);
    if (dicht) { if (e.timeStamp - sinds < 500 || Math.abs(d) < 60) return; dicht = false; som = 0; }
    if (op === hor) { som = 0; op = !hor; }
    som += d;
    if (Math.abs(som) >= 90) { const s = som; som = 0; dicht = true; sinds = e.timeStamp; klaar(s, op); } else toon(op ? 0 : -som * .7, op ? -som * .7 : 0);
  };
  el.addEventListener('touchstart', start, { passive: true }); el.addEventListener('touchmove', move, { passive: false }); el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  el.addEventListener('wheel', wiel, { passive: false });
  return () => { clearTimeout(rust); el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); el.removeEventListener('wheel', wiel); };
}, []);
