import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { addDays, addMonths, cap, dag, diff, DK, dow, dt, hm, MAANDEN, monday, nowMin, range, today } from './dates.ts';
import { type Task, isAfs, KLAAR, occurrences, progress, staat, minuten } from './model.ts';
import { addTask, closeItem, getData, getUi, openItem, setTask, setUi, useData, useUi, type Mode, standaard } from './store.ts';
import { locate, setDrag, setLocator, startDrag, useDrag, type Spot } from './drag.ts';
import { AreaSeg, I, klas, kleur, Menu, Seg, tint } from './ui.tsx';
import { useVeeg } from './veeg.ts';
import { carry, Slide, Thumb, useLeaving, usePresence } from './motion.tsx';

const H = 60;
// Waar je was gebleven, zodat wisselen tussen dag, week en maand niet verspringt.
let hoogte: number | null = null;
/** Van een link alleen de site, anders de plek zelf. */
export const waarKort = (s: string) => /^https?:\/\//i.test(s) ? 'Online' : s;
type Ev = { t: Task; virt: boolean; date: string };
export const useMin = () => { const [m, set] = useState(nowMin); useEffect(() => { const i = setInterval(() => set(nowMin()), 20_000); return () => clearInterval(i); }, []); return m; };
export const useSmall = () => { const q = '(max-width: 860px)'; const [s, set] = useState(() => matchMedia(q).matches); useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []); return s; };

/** Pas een plek in de agenda toe op een taak. */
export const place = (t: Task, s: Spot, grab = 0): Task => {
  if (s.zone === 'uren') return { ...t, date: s.date, end: null, start: Math.max(0, Math.min(1440 - minuten(t), Math.round((s.min - grab) / 30) * 30)) };
  const len = t.end && t.date ? diff(t.date, t.end) : 0;
  return { ...t, date: s.date, end: len ? addDays(s.date, len) : null, start: s.zone === 'banen' ? null : t.start };
};
const moved = (a: Task, b: Task) => a.date !== b.date || a.start !== b.start || a.dur !== b.dur || a.end !== b.end;
const commit = (from: Task, to: Task) => { if (moved(from, to)) setTask(from.id, { date: to.date, start: to.start, dur: to.dur, end: to.end }); };
/** Slepen vanuit een lijst (nog in te plannen) naar de agenda. */
export const dragIn = (e: React.PointerEvent, t: Task) => {
  let p = t, card: ReturnType<typeof carry> | null = null;
  const x0 = e.clientX, y0 = e.clientY, id = CSS.escape(t.id);
  startDrag(e, {
    onStart: () => { card = carry(t.title || 'Naamloos', tint(t) as Record<string, string>, x0, y0); },
    onMove: (x, y) => { const s = locate(x, y); p = s ? place(t, s) : t; setDrag({ task: p, soort: 'land' }); card?.move(x, y, !p.date ? '' : p.start != null ? hm(p.start) : cap(dag(p.date).split(' ')[0])); },
    onEnd: ok => {
      const done = ok && p.date; if (done) commit(t, p); setDrag(null);
      requestAnimationFrame(() => card?.drop(document.querySelector(done ? `.uren .ev[data-id="${id}"],.bar[data-id="${id}"],.chip[data-id="${id}"]` : `.it[data-id="${id}"]`)));
    }, onClick: () => openItem(t.id),
  });
};
const dragMove = (e: React.PointerEvent, t: Task) => {
  const s0 = locate(e.clientX, e.clientY);
  const grab = s0?.zone === 'uren' && t.start != null ? s0.min - t.start : 0, off = s0 && t.date ? diff(t.date, s0.date) : 0;
  let p = t;
  startDrag(e, {
    onMove: (x, y) => { const s = locate(x, y); if (s) p = place(t, t.start == null && s.zone === 'uren' ? s : { ...s, date: addDays(s.date, -off) }, grab); setDrag({ task: p, soort: 'til' }); },
    onEnd: ok => { if (ok) commit(t, p); setDrag(null); }, onClick: () => openItem(t.id),
  });
};
const dragEdge = (e: React.PointerEvent, t: Task) => {
  let p = t;
  startDrag(e, {
    onMove: (x, y) => {
      const s = locate(x, y); if (!s) return;
      if (t.start != null) { if (s.zone === 'uren') p = { ...t, dur: Math.max(1, Math.min((1440 - t.start) / 30, Math.round((s.min - t.start) / 30))) }; }
      else p = { ...t, end: s.date > t.date! ? s.date : null };
      setDrag({ task: p, soort: 'rek' });
    },
    onEnd: ok => { if (ok) commit(t, p); setDrag(null); }, onClick: () => openItem(t.id),
  });
};

const useVisible = (from: string, to: string) => {
  const d = useData(), { area } = useUi(), drag = useDrag();
  return useMemo(() => {
    const out: Ev[] = [];
    for (const raw of d.tasks) {
      if (area !== 'alles' && raw.area !== area) continue;
      const t = drag?.task.id === raw.id ? drag.task : raw;
      if (t.date && t.date <= to && (t.end ?? t.date) >= from) out.push({ t, virt: false, date: t.date });
      for (const x of occurrences(raw, from, to)) out.push({ t: raw, virt: true, date: x });
    }
    return out;
  }, [d, area, drag, from, to]);
};

type Spotted = { e: Ev; col: number; cols: number; day: number };
const evKey = (e: Ev) => e.virt ? e.t.id + e.date : e.t.id;
const EvBlock = ({ e, col, cols, day, n, sel, out, drag }: Spotted & { n: number; sel: boolean; out: boolean; drag: string }) => {
  const { t } = e, h = minuten(t), pr = progress(t);
  return <div role="button" tabIndex={0} inert={out} className={`ev ${klas(t)} ${out ? 'uit' : ''} ${drag} ${e.virt ? 'virt' : ''} ${t.status === KLAAR ? 'klaar' : ''} ${sel ? 'sel' : ''} ${h <= 30 ? 'mini' : ''} ${h < 25 ? 'kort' : ''}`} data-id={t.id}
    aria-label={`${t.title || 'Naamloos'}, ${dag(e.date)} ${hm(t.start!)} tot ${hm(t.start! + h)}, ${staat(t, getData().settings)}${t.waar ? `, ${t.waar}` : ''}`}
    style={{ ...tint(t), top: t.start! / 60 * H + 1, height: Math.max(17, h / 60 * H - 3), left: `calc(${(day + col / cols) / n * 100}% + 3px)`, width: `calc(${100 / cols / n}% - 6px)` }}
    onPointerDown={ev => e.virt ? startDrag(ev, { onMove() {}, onEnd() {}, onClick: () => openItem(t.id) }) : dragMove(ev, t)}
    onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openItem(t.id); } }}>
    <div className="ci"><b>{isAfs(t) && <I n="afs" s={14} cls="ai" />}{t.title || 'Naamloos'}</b>{h > 30 && <span>{hm(t.start!)}<em> tot {hm(t.start! + h)}</em></span>}{isAfs(t) && h >= 60 && (t.waar || t.met) && <span className="waar el">{[t.waar && waarKort(t.waar), t.met].filter(Boolean).join(', ')}</span>}</div>
    {!e.virt && !isAfs(t) && <i className="prog" style={{ width: `${pr * 100}%` }} />}
    {!e.virt && <i className="edge" onPointerDown={ev => dragEdge(ev, t)} />}
  </div>;
};

/** Zet overlappende blokjes naast elkaar. */
const columns = (evs: Ev[]) => {
  const s = [...evs].sort((a, b) => a.t.start! - b.t.start! || b.t.dur - a.t.dur), out: { e: Ev; col: number; cols: number }[] = [];
  let group: typeof out = [], ends: number[] = [], until = -1;
  const flush = () => { group.forEach(g => { g.cols = ends.length; }); out.push(...group); group = []; ends = []; };
  for (const e of s) {
    const a = e.t.start!, b = a + Math.max(20, minuten(e.t));
    if (a >= until) { flush(); until = -1; }
    let c = ends.findIndex(x => x <= a); if (c < 0) c = ends.length;
    ends[c] = b; until = Math.max(until, b); group.push({ e, col: c, cols: 1 });
  }
  flush(); return out;
};
const lanes = (evs: Ev[], from: string, n: number) => {
  const rows: number[] = [];
  return [...evs].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (b.t.end ?? b.date) > (a.t.end ?? a.date) ? 1 : -1).map(e => {
    const len = e.t.end && e.t.date ? diff(e.t.date, e.t.end) : 0;
    const a = Math.max(0, diff(from, e.date)), b = Math.min(n - 1, diff(from, e.date) + len);
    let row = rows.findIndex(x => x < a); if (row < 0) row = rows.length;
    rows[row] = b; return { e, a, b, row };
  });
};

const Events = ({ list, n }: { list: Spotted[]; n: number }) => {
  const { open } = useUi(), dr = useDrag(), items = useLeaving(list, s => evKey(s.e), 240);
  return <div className="evs">{items.map(({ k, x, out }) => <EvBlock key={k} {...x} n={n} out={out} sel={open === x.e.t.id} drag={!x.e.virt && dr?.task.id === x.e.t.id ? dr.soort : ''} />)}</div>;
};
const Bars = ({ list, n }: { list: ReturnType<typeof lanes>; n: number }) => {
  const { open } = useUi(), dr = useDrag(), items = useLeaving(list, s => evKey(s.e), 240);
  return <>{items.map(({ k, x: { e, a, b, row }, out }) => <div key={k} role="button" tabIndex={0} data-id={e.t.id} inert={out}
    className={`bar ${klas(e.t)} ${out ? 'uit' : ''} ${!e.virt && dr?.task.id === e.t.id ? dr.soort : ''} ${e.virt ? 'virt' : ''} ${e.t.status === KLAAR ? 'klaar' : ''} ${open === e.t.id ? 'sel' : ''}`} aria-label={`${e.t.title || 'Naamloos'}, ${dag(e.date)}${e.t.end ? ` tot en met ${dag(e.t.end)}` : ''}, ${staat(e.t, getData().settings)}`}
    style={{ ...tint(e.t), top: row * 35, left: `calc(${a / n * 100}% + 3px)`, width: `calc(${(b - a + 1) / n * 100}% - 6px)` }}
    onPointerDown={ev => e.virt ? startDrag(ev, { onMove() {}, onEnd() {}, onClick: () => openItem(e.t.id) }) : dragMove(ev, e.t)}
    onKeyDown={ev => { if (ev.key === 'Enter') openItem(e.t.id); }}>
    {isAfs(e.t) ? <I n="afs" s={15} /> : <i className="sq" style={{ background: 'var(--c)' }} />}<span className="el">{e.t.title || 'Naamloos'}</span><span className="w">{staat(e.t, getData().settings)}</span>
    {!e.virt && <i className="edge" onPointerDown={ev => dragEdge(ev, e.t)} />}</div>)}</>;
};

export const DayGrid = ({ days, header = true }: { days: string[]; header?: boolean }) => {
  const n = days.length, from = days[0], to = days[n - 1], evs = useVisible(from, to), now = useMin(), t0 = today();
  const box = useRef<HTMLDivElement>(null), grid = useRef<HTMLDivElement>(null), band = useRef<HTMLDivElement>(null);
  const [fresh, setFresh] = useState<{ date: string; a: number; b: number } | null>(null);
  const bars = lanes(evs.filter(e => e.t.start == null), from, n), rows = Math.max(1, ...bars.map(b => b.row + 1));

  useLayoutEffect(() => { box.current!.scrollTop = hoogte ?? Math.max(0, (days.includes(t0) ? Math.min(8, Math.floor(nowMin() / 60) - 1) : 8) * H - 12); }, []);
  useEffect(() => {
    const at = (x: number, y: number): Spot | null => {
      const b = box.current!.getBoundingClientRect(), g = grid.current!.getBoundingClientRect(), k = band.current!.getBoundingClientRect();
      if (x < g.left || x >= g.right || y < b.top || y > b.bottom) return null;
      const date = days[Math.min(n - 1, Math.floor((x - g.left) / g.width * n))];
      return y < k.bottom ? { zone: 'banen', date, min: 0 } : { zone: 'uren', date, min: Math.max(0, Math.min(1439, (y - g.top) / H * 60)) };
    };
    setLocator({
      at, scroll: (x, y) => {
        const b = box.current!.getBoundingClientRect(), k = band.current!.getBoundingClientRect().bottom;
        if (x < b.left || x > b.right) return;
        if (y > b.bottom - 44) box.current!.scrollTop += 9; else if (y > k && y < k + 28) box.current!.scrollTop -= 9;
      },
    });
    return () => setLocator(null);
  }, [days.join()]);

  const make = (o: Partial<Task>) => openItem(addTask({ project: getUi().project, area: standaard(), ...o }).id);
  const create = (e: React.PointerEvent) => {
    if (e.target !== e.currentTarget) return;
    const s = locate(e.clientX, e.clientY); if (!s) return;
    if (getUi().open && e.pointerType !== 'mouse') return closeItem();
    const a = Math.floor(s.min / 30) * 30; let b = a + 30;
    startDrag(e, {
      onMove: (x, y) => { const m = locate(x, y); if (m?.zone === 'uren') { b = Math.max(a + 30, Math.ceil(m.min / 30) * 30); setFresh({ date: s.date, a, b }); } },
      onEnd: ok => { setFresh(null); if (ok) make({ date: s.date, start: a, dur: (b - a) / 30 }); },
      onClick: () => make({ date: s.date, start: a, dur: Math.min(2, (1440 - a) / 30) }),
    });
  };
  const cols = { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` };
  const spots = days.flatMap((d, day) => columns(evs.filter(e => e.t.start != null && e.date === d)).map(c => ({ ...c, day })));
  return <div className="cal" ref={box} onScroll={e => { hoogte = e.currentTarget.scrollTop; }}>
    <div className="top">
      {header && <Slide k={from} className="heads"><div style={cols}>{days.map(d => <div key={d} className={d === t0 ? 'nu' : ''}><button className={`day ${d === t0 ? 'on' : ''}`} aria-label={dag(d)} onClick={() => setUi({ mode: 'dag', anchor: d })}>{DK[dow(d)]} <b>{dt(d).getDate()}</b></button></div>)}</div></Slide>}
      <div className="band" ref={band}>
        <span className="hint">Dagen</span>
        <Slide k={from} className="banen">
          <div className="cells" style={cols}>{days.map(d => <div key={d} className={d === t0 && n > 1 ? 'nu' : ''} onPointerDown={e => { if (e.pointerType === 'mouse' || !getUi().open) startDrag(e, { onMove() {}, onEnd() {}, onClick: () => make({ date: d }) }); else closeItem(); }} />)}</div>
          <div className="bars" style={{ height: rows * 35 + 5 }}><Bars list={bars} n={n} /></div>
        </Slide>
      </div>
    </div>
    <div className="uren" style={{ height: 24 * H }}>
      <div className="hh">{Array.from({ length: 23 }, (_, i) => <span key={i} style={{ top: (i + 1) * H }}>{hm((i + 1) * 60)}</span>)}</div>
      <div className="grid" ref={grid}><Slide k={from}>
        <div className="cols" style={cols}>{days.map(d => <div key={d} className={`col ${d === t0 && n > 1 ? 'nu' : ''}`} style={{ backgroundSize: `100% ${H}px` }} onPointerDown={create}>
          {fresh?.date === d && <div className="ev nieuw" style={{ top: fresh.a / 60 * H + 1, height: (fresh.b - fresh.a) / 60 * H - 3, left: 3, right: 3 }}><b>Nieuw blokje</b><span>{hm(fresh.a)} tot {hm(fresh.b)}</span></div>}
          {d === t0 && <div className="now" style={{ top: now / 60 * H }}><i /></div>}
        </div>)}</div>
        <Events list={spots} n={n} />
      </Slide></div>
    </div>
  </div>;
};

const Month = ({ anchor }: { anchor: string }) => {
  const first = `${anchor.slice(0, 8)}01`, from = monday(first), days = range(from, 42), evs = useVisible(from, days[41]), t0 = today(), small = useSmall(), dr = useDrag();
  const box = useRef<HTMLDivElement>(null), shown = days[35].slice(0, 7) === first.slice(0, 7) ? days : days.slice(0, 35);
  useEffect(() => {
    setLocator({ scroll() {}, at: (x, y) => { const d = (document.elementFromPoint(x, y)?.closest('[data-date]') as HTMLElement | null)?.dataset.date; return d ? { zone: 'dag', date: d, min: 0 } : null; } });
    return () => setLocator(null);
  }, []);
  return <div className="month" ref={box}><div className="mh">{range(from, 7).map(d => <span key={d}>{DK[dow(d)]}</span>)}</div>
    <Slide k={first} className="maand"><div className="mg" style={{ gridTemplateRows: `repeat(${shown.length / 7}, minmax(0, 1fr))` }}>{shown.map(d => {
      const list = evs.filter(e => e.virt || !e.t.end ? e.date === d : e.t.date! <= d && e.t.end >= d).sort((a, b) => (a.t.start ?? -1) - (b.t.start ?? -1)), max = small ? 4 : 3;
      return <div key={d} data-date={d} className={`${d.slice(0, 7) !== first.slice(0, 7) ? 'uit' : ''}`}>
        <button className={`day ${d === t0 ? 'on' : ''}`} aria-label={`${dag(d)}, ${list.length} blokjes`} onClick={() => setUi({ mode: 'dag', anchor: d })}><b>{dt(d).getDate()}</b></button>
        <div className={small ? 'dots' : ''}>{list.slice(0, max).map(e => small ? <i key={e.t.id} className="sq" style={{ background: kleur(e.t)[0] }} /> :
          <div key={e.t.id} data-id={e.t.id} role="button" tabIndex={0} className={`chip ${klas(e.t)} ${dr?.task.id === e.t.id && !e.virt ? dr.soort : ''} ${e.virt ? 'virt' : ''} ${e.t.status === KLAAR ? 'klaar' : ''}`} style={tint(e.t)} onPointerDown={ev => e.virt ? startDrag(ev, { onMove() {}, onEnd() {}, onClick: () => openItem(e.t.id) }) : dragMove(ev, e.t)} onKeyDown={ev => { if (ev.key === 'Enter') openItem(e.t.id); }}>
            {isAfs(e.t) && <I n="afs" s={13} cls="ai" />}<span className="el">{e.t.title || 'Naamloos'}</span>{e.t.start != null && <em>{hm(e.t.start)}</em>}</div>)}
          {!small && list.length > max && <button className="meer" onClick={() => setUi({ mode: 'dag', anchor: d })}>nog {list.length - max}</button>}</div>
      </div>;
    })}</div></Slide></div>;
};

/** De week in het klein, voor telefoon. `n` dagen vanaf `anchor` zijn in beeld. */
const Strip = ({ anchor, n }: { anchor: string; n: number }) => {
  const swipe = useRef<{ x: number; y: number } | null>(null), from = monday(anchor), last = addDays(anchor, n - 1);
  const days = range(from, 7), evs = useVisible(from, days[6]), bars = lanes(evs.filter(e => e.t.start == null), from, 7).filter(b => b.row < 3), t0 = today();
  return <div className="strip" onTouchStart={e => { swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }} onTouchEnd={e => { const s = swipe.current; if (!s) return; const dx = e.changedTouches[0].clientX - s.x; if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - s.y)) setUi({ anchor: addDays(anchor, dx < 0 ? 7 : -7) }); }}>
    <Slide k={from}><div className="days">{days.map(d => <button key={d} aria-label={dag(d)} aria-pressed={d === anchor} className={`${d === anchor ? 'on' : d > anchor && d <= last ? 'mee' : ''} ${d === t0 ? 'nu' : ''}`} onClick={() => setUi({ anchor: d })}>{DK[dow(d)]}<b>{dt(d).getDate()}</b></button>)}<Thumb /></div>
    <div className="thin" style={{ height: bars.length ? (Math.max(...bars.map(b => b.row)) + 1) * 13 : 0 }}>{bars.map(b => <i key={evKey(b.e)} style={{ background: kleur(b.e.t)[0], top: b.row * 13, left: `calc(${b.a / 7 * 100}% + 3px)`, width: `calc(${(b.b - b.a + 1) / 7 * 100}% - 6px)` }} />)}</div></Slide></div>;
};

export const step = (dir: 1 | -1) => { const { mode, anchor } = getUi(); setUi({ anchor: mode === 'dag' ? addDays(anchor, dir) : mode === 'week' ? addDays(anchor, (matchMedia('(max-width: 860px)').matches ? 3 : 7) * dir) : addMonths(`${anchor.slice(0, 8)}01`, dir) }); };
export const Agenda = () => {
  const { mode, anchor } = useUi(), small = useSmall(), t0 = today();
  const days = mode === 'dag' ? [anchor] : small ? range(anchor, 3) : range(monday(anchor), 7);
  const mid = mode === 'week' && !small ? addDays(monday(anchor), 3) : anchor, year = mid.slice(0, 4) === t0.slice(0, 4) ? '' : ` ${mid.slice(0, 4)}`;
  const here = mode === 'maand' ? anchor.slice(0, 7) === t0.slice(0, 7) : days.includes(t0), [back, leaving] = usePresence(!here, 260);
  const veld = useRef<HTMLDivElement>(null);
  useVeeg(veld, { staand: () => getUi().mode === 'maand', stap: step });
  const views = <Seg<Mode> label="Weergave" value={mode} options={[['dag', 'Dag'], ['week', small ? '3 dagen' : 'Week'], ['maand', 'Maand']]} onChange={v => setUi({ mode: v })} />;
  return <section className="agenda">
    <header className="bar-top">
      <h1 key={mid.slice(0, 7)}>{cap(MAANDEN[dt(mid).getMonth()])}{year}</h1>
      {(!small || mode === 'maand') && <div className="stap"><button className="ib" aria-label="Vorige" onClick={() => step(-1)}><I n="l" s={17} /></button><button className="ib" aria-label="Volgende" onClick={() => step(1)}><I n="r" s={17} /></button></div>}
      {!small && back && <button className={`btn terug ${leaving ? 'uit' : ''}`} inert={leaving} onClick={() => setUi({ anchor: t0 })}>Vandaag</button>}
      <div className="sp" />
      {small && back && <button className={`btn terug ${leaving ? 'uit' : ''}`} inert={leaving} onClick={() => setUi({ anchor: t0 })}>Vandaag</button>}
      {small ? <Menu><span className="mut">Weergave</span>{views}<span className="mut">Laat zien</span><AreaSeg /></Menu> : views}
      {!small && <button className="btn k" aria-label="Nieuw blokje" onClick={() => setUi({ quick: 'nieuw' })}><I n="plus" s={16} /><span className="lb">Nieuw blokje</span></button>}
    </header>
    {small && mode !== 'maand' && <Strip anchor={anchor} n={days.length} />}
    <div className="mveeg" ref={veld}>{mode === 'maand' ? <Month anchor={anchor} /> : <DayGrid key={mode + small} days={days} header={!small || mode === 'week'} />}</div>
  </section>;
};
