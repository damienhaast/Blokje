import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const css = getComputedStyle(document.documentElement);
export const ease = (name: '--veer' | '--glij') => css.getPropertyValue(name).trim() || 'ease-out';

/** Houdt iets nog even vast nadat het weg is, zodat het kan verdwijnen in plaats van wegspringen. */
export const usePresence = <T,>(v: T | null | undefined | false, ms = 340): [T | null, boolean] => {
  const last = useRef<T | null>(null), [, re] = useState(0);
  if (v) last.current = v;
  useEffect(() => { if (v) return; const t = setTimeout(() => { last.current = null; re(x => x + 1); }, ms); return () => clearTimeout(t); }, [!v]);
  return [v || last.current, !v];
};

type Item<T> = { k: string; x: T; out: boolean; fresh: boolean };
/** Hetzelfde voor een lijst: wat verdwijnt blijft even op zijn plek staan, wat er later bijkomt is `fresh`. */
export const useLeaving = <T,>(list: T[], key: (x: T) => string, ms = 420) => {
  const st = useRef<{ items: Item<T>[]; first: boolean }>({ items: [], first: true }).current, [, re] = useState(0);
  const keys = new Set(list.map(key)), old = new Map(st.items.map(i => [i.k, i]));
  const next: Item<T>[] = list.map(x => { const k = key(x), o = old.get(k); return { k, x, out: false, fresh: o ? o.fresh : !st.first }; });
  st.items.forEach((i, n) => {
    if (keys.has(i.k)) return;
    const prev = st.items[n - 1];
    next.splice(prev ? next.findIndex(y => y.k === prev.k) + 1 : 0, 0, { ...i, out: true });
  });
  st.items = next; st.first = false;
  const gone = next.filter(i => i.out).map(i => i.k).join('|');
  useEffect(() => { if (!gone) return; const t = setTimeout(() => { st.items = st.items.filter(i => !i.out); re(x => x + 1); }, ms); return () => clearTimeout(t); }, [gone]);
  return next;
};

/** Schuift naar de volgende of vorige periode. `k` moet op volgorde te sorteren zijn, zoals een datum. */
export const Slide = ({ k, className = '', children }: { k: string; className?: string; children: ReactNode }) => {
  const st = useRef({ k, node: children, old: null as null | { k: string; node: ReactNode }, dir: 1 }).current, [, re] = useState(0);
  if (st.k !== k) { st.dir = k > st.k ? 1 : -1; st.old = { k: st.k, node: st.node }; st.k = k; }
  st.node = children;
  useEffect(() => { if (!st.old) return; const t = setTimeout(() => { st.old = null; re(x => x + 1); }, 480); return () => clearTimeout(t); }, [k]);
  return <div className={`slide ${className} ${st.old ? 'gaat' : ''}`} style={{ '--d': st.dir } as React.CSSProperties}>
    {st.old && <div key={st.old.k} className="laag oud" inert>{st.old.node}</div>}<div key={k} className="laag">{children}</div></div>;
};

/** Het vlakje achter de gekozen knop. Glijdt mee naar de volgende keuze. */
export const Thumb = ({ sel = '.on' }: { sel?: string }) => {
  const r = useRef<HTMLElement>(null);
  const fit = (jump: boolean) => {
    const el = r.current; if (!el) return;
    const on = el.parentElement!.querySelector<HTMLElement>(sel);
    if (!on?.offsetWidth) { el.style.opacity = '0'; return; }
    const cut = jump || el.style.opacity !== '1';
    if (cut) el.style.transition = 'none';
    Object.assign(el.style, { translate: `${on.offsetLeft}px ${on.offsetTop}px`, width: `${on.offsetWidth}px`, height: `${on.offsetHeight}px`, opacity: '1' });
    if (cut) { void el.offsetWidth; el.style.transition = ''; }
  };
  useLayoutEffect(() => fit(false));
  useEffect(() => { const o = new ResizeObserver(() => fit(true)); o.observe(r.current!.parentElement!); return () => o.disconnect(); }, []);
  return <i className="duim" ref={r} aria-hidden />;
};

/** Open en dicht, onthouden op dit apparaat. */
export const useFold = (name: string): [boolean, () => void] => {
  const key = `dicht:${name}`, [shut, set] = useState(() => { try { return localStorage.getItem(key) === '1'; } catch { return false; } });
  return [shut, () => { const v = !shut; set(v); try { if (v) localStorage.setItem(key, '1'); else localStorage.removeItem(key); } catch { /* privémodus */ } }];
};
export const Fold = ({ shut, children }: { shut: boolean; children: ReactNode }) => <div className={`vouw ${shut ? 'dicht' : ''}`} inert={shut}><div>{children}</div></div>;

export const pop = (el: Element) => { if (!calm.matches) el.animate([{ scale: 1 }, { scale: .78, offset: .25 }, { scale: 1.16, offset: .6 }, { scale: 1 }], { duration: 380, easing: 'ease-out' }); };
/** Iets is klaar: er springen een paar blokjes los. */
export const burst = (el: Element, color: string) => {
  navigator.vibrate?.(8);
  if (calm.matches) return;
  const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
  for (let i = 0; i < 9; i++) {
    const p = document.createElement('i'), a = i / 9 * Math.PI * 2 + Math.random() * .5, d = 26 + Math.random() * 20, s = 5 + Math.random() * 5;
    p.className = 'snipper'; Object.assign(p.style, { left: `${x - s / 2}px`, top: `${y - s / 2}px`, width: `${s}px`, height: `${s}px`, background: color });
    document.body.append(p);
    p.animate([{ transform: 'scale(.3)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) rotate(${(Math.random() - .5) * 200}deg)`, opacity: 1, offset: .55 },
      { transform: `translate(${Math.cos(a) * d * 1.25}px,${Math.sin(a) * d * 1.25 + 14}px) rotate(${(Math.random() - .5) * 320}deg) scale(.2)`, opacity: 0 }], { duration: 620 + Math.random() * 160, easing: 'cubic-bezier(.16,.8,.3,1)' }).onfinish = () => p.remove();
  }
};

/** Het kaartje dat je draagt: volgt je hand met een veer en helt mee met je snelheid. */
export const carry = (title: string, tint: Record<string, string>, x: number, y: number) => {
  const el = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span');
  el.className = 'ghost ev'; b.textContent = title; el.append(b, s);
  for (const k in tint) el.style.setProperty(k, tint[k]);
  document.body.append(el);
  let tx = x, ty = y, cx = x, cy = y, tilt = 0, raf = 0, t0 = performance.now();
  const put = () => { el.style.transform = `translate(${cx}px,${cy}px) translate(-50%,-50%) rotate(${tilt}deg)`; };
  const frame = (t: number) => {
    const dt = Math.min(40, t - t0); t0 = t;
    const f = calm.matches ? 1 : 1 - Math.exp(-dt / 38), dx = (tx - cx) * f;
    cx += dx; cy += (ty - cy) * f;
    tilt += ((calm.matches ? 0 : Math.max(-11, Math.min(11, dx * .9 - 3))) - tilt) * (1 - Math.exp(-dt / 90));
    put(); raf = requestAnimationFrame(frame);
  };
  put(); raf = requestAnimationFrame(frame);
  if (!calm.matches) el.animate([{ scale: .8, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 260, easing: ease('--veer') });
  return {
    move(nx: number, ny: number, label: string) { tx = nx; ty = ny; if (s.textContent !== label) s.textContent = label; },
    /** Land op de plek waar het hoort. */
    drop(to: Element | null | undefined) {
      cancelAnimationFrame(raf);
      if (!to || calm.matches) { el.remove(); return; }
      const r = to.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
      el.animate([{ transform: el.style.transform, width: `${w}px`, height: `${h}px`, opacity: 1 }, { opacity: 1, offset: .7 },
        { transform: `translate(${r.left + r.width / 2}px,${r.top + r.height / 2}px) translate(-50%,-50%) rotate(0deg)`, width: `${r.width}px`, height: `${r.height}px`, opacity: 0 }],
      { duration: 300, easing: 'cubic-bezier(.3,.9,.3,1)', fill: 'forwards' }).onfinish = () => el.remove();
    },
  };
};
