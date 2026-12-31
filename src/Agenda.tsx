import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { addDays, addMonths, cap, dag, diff, DK, dow, dt, hm, MAANDEN, monday, nowMin, range, today, weekNo } from './dates.ts';
import { type Task, KLAAR, occurrences, progress, STATUS } from './model.ts';
import { addTask, closeItem, getUi, openItem, setTask, setUi, useData, useUi, type Mode } from './store.ts';
import { locate, setDrag, setLocator, startDrag, useDrag, type Spot } from './drag.ts';
import { I, kleur, Seg, tint } from './ui.tsx';

const H = 60;
type Ev = { t: Task; virt: boolean; date: string };
export const useMin = () => { const [m, set] = useState(nowMin); useEffect(() => { const i = setInterval(() => set(nowMin()), 20_000); return () => clearInterval(i); }, []); return m; };
export const useSmall = () => { const q = '(max-width: 860px)'; const [s, set] = useState(() => matchMedia(q).matches); useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []); return s; };

/** Pas een plek in de agenda toe op een taak. */
export const place = (t: Task, s: Spot, grab = 0): Task => {
  if (s.zone === 'uren') return { ...t, date: s.date, end: null, start: Math.max(0, Math.min(1440 - t.dur * 30, Math.round((s.min - grab) / 30) * 30)) };
  const len = t.end && t.date ? diff(t.date, t.end) : 0;
  return { ...t, date: s.date, end: len ? addDays(s.date, len) : null, start: s.zone === 'banen' ? null : t.start };
};
const moved = (a: Task, b: Task) => a.date !== b.date || a.start !== b.start || a.dur !== b.dur || a.end !== b.end;
const commit = (from: Task, to: Task) => { if (moved(from, to)) setTask(from.id, { date: to.date, start: to.start, dur: to.dur, end: to.end }); };
/** Slepen vanuit een lijst (nog in te plannen) naar de agenda. */
export const dragIn = (e: React.PointerEvent, t: Task) => {
  let p = t;
  startDrag(e, {
    onMove: (x, y) => { const s = locate(x, y); p = s ? place(t, s) : t; setDrag({ task: p, ghost: { x, y } }); },
    onEnd: ok => { setDrag(null); if (ok) commit(t, p); }, onClick: () => openItem(t.id),
  });
};
const dragMove = (e: React.PointerEvent, t: Task) => {
  const s0 = locate(e.clientX, e.clientY);
  const grab = s0?.zone === 'uren' && t.start != null ? s0.min - t.start : 0, off = s0 && t.date ? diff(t.date, s0.date) : 0;
  let p = t;
  startDrag(e, {
    onMove: (x, y) => { const s = locate(x, y); if (s) p = place(t, t.start == null && s.zone === 'uren' ? s : { ...s, date: addDays(s.date, -off) }, grab); setDrag({ task: p, ghost: null }); },
    onEnd: ok => { setDrag(null); if (ok) commit(t, p); }, onClick: () => openItem(t.id),
  });
};
const dragEdge = (e: React.PointerEvent, t: Task) => {
  let p = t;
  startDrag(e, {
    onMove: (x, y) => {
      const s = locate(x, y); if (!s) return;
      if (t.start != null) { if (s.zone === 'uren') p = { ...t, dur: Math.max(1, Math.min((1440 - t.start) / 30, Math.round((s.min - t.start) / 30))) }; }
      else p = { ...t, end: s.date > t.date! ? s.date : null };
      setDrag({ task: p, ghost: null });
    },
    onEnd: ok => { setDrag(null); if (ok) commit(t, p); }, onClick: () => openItem(t.id),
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

const EvBlock = ({ e, col, cols, sel }: { e: Ev; col: number; cols: number; sel: boolean }) => {
  const { t } = e, h = t.dur * 30, pr = progress(t);
  return <div role="button" tabIndex={0} className={`ev ${e.virt ? 'virt' : ''} ${t.status === KLAAR ? 'klaar' : ''} ${sel ? 'sel' : ''} ${h <= 30 ? 'mini' : ''}`} data-id={t.id}
    aria-label={`${t.title || 'Naamloos'}, ${dag(e.date)} ${hm(t.start!)} tot ${hm(t.start! + h)}, ${STATUS[t.status]}`}
    style={{ ...tint(t.project), top: t.start! / 60 * H + 1, height: h / 60 * H - 3, left: `calc(${col / cols * 100}% + 3px)`, width: `calc(${100 / cols}% - 6px)` }}
    onPointerDown={ev => e.virt ? startDrag(ev, { onMove() {}, onEnd() {}, onClick: () => openItem(t.id) }) : dragMove(ev, t)}
    onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openItem(t.id); } }}>
    <div className="ci"><b>{t.title || 'Naamloos'}</b>{h > 30 && <span>{hm(t.start!)}<em> tot {hm(t.start! + h)}</em></span>}</div>
    {!e.virt && pr > 0 && <i className="prog" style={{ width: `${pr * 100}%` }} />}
    {!e.virt && <i className="edge" onPointerDown={ev => dragEdge(ev, t)} />}
  </div>;
};

/** Zet overlappende blokjes naast elkaar. */
const columns = (evs: Ev[]) => {
  const s = [...evs].sort((a, b) => a.t.start! - b.t.start! || b.t.dur - a.t.dur), out: { e: Ev; col: number; cols: number }[] = [];
  let group: typeof out = [], ends: number[] = [], until = -1;
  const flush = () => { group.forEach(g => { g.cols = ends.length; }); out.push(...group); group = []; ends = []; };
  for (const e of s) {
    const a = e.t.start!, b = a + e.t.dur * 30;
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

export const DayGrid = ({ days, header = true }: { days: string[]; header?: boolean }) => {
  const n = days.length, from = days[0], to = days[n - 1], evs = useVisible(from, to), { open } = useUi(), now = useMin(), t0 = today();
  const box = useRef<HTMLDivElement>(null), grid = useRef<HTMLDivElement>(null), band = useRef<HTMLDivElement>(null);
  const [fresh, setFresh] = useState<{ date: string; a: number; b: number } | null>(null);
  const bars = lanes(evs.filter(e => e.t.start == null), from, n), rows = Math.max(1, ...bars.map(b => b.row + 1));

  useLayoutEffect(() => { box.current!.scrollTop = Math.max(0, (days.includes(t0) ? Math.min(8, Math.floor(nowMin() / 60) - 1) : 8) * H - 12); }, []);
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

  const make = (o: Partial<Task>) => openItem(addTask({ project: getUi().project, area: getUi().area === 'werk' ? 'werk' : 'prive', ...o }).id);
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
  return <div className="cal" ref={box}>
    <div className="top">
      {header && <div className="heads" style={cols}>{days.map(d => <div key={d} className={d === t0 ? 'nu' : ''}><button className={`day ${d === t0 ? 'on' : ''}`} aria-label={dag(d)} onClick={() => setUi({ mode: 'dag', anchor: d })}>{DK[dow(d)]} <b>{dt(d).getDate()}</b></button></div>)}</div>}
      <div className="band" ref={band}>
        <span className="hint">Dagen</span>
        <div className="cells" style={cols}>{days.map(d => <div key={d} className={d === t0 && n > 1 ? 'nu' : ''} onPointerDown={e => { if (e.pointerType === 'mouse' || !getUi().open) startDrag(e, { onMove() {}, onEnd() {}, onClick: () => make({ date: d }) }); else closeItem(); }} />)}</div>
        <div className="bars" style={{ height: rows * 35 + 5 }}>{bars.map(({ e, a, b, row }) => <div key={e.t.id + e.date} role="button" tabIndex={0} data-id={e.t.id}
          className={`bar ${e.virt ? 'virt' : ''} ${e.t.status === KLAAR ? 'klaar' : ''} ${open === e.t.id ? 'sel' : ''}`} aria-label={`${e.t.title || 'Naamloos'}, ${dag(e.date)}${e.t.end ? ` tot en met ${dag(e.t.end)}` : ''}, ${STATUS[e.t.status]}`}
          style={{ ...tint(e.t.project), top: row * 35, left: `calc(${a / n * 100}% + 3px)`, width: `calc(${(b - a + 1) / n * 100}% - 6px)` }}
          onPointerDown={ev => e.virt ? startDrag(ev, { onMove() {}, onEnd() {}, onClick: () => openItem(e.t.id) }) : dragMove(ev, e.t)}
          onKeyDown={ev => { if (ev.key === 'Enter') openItem(e.t.id); }}>
          <i className="sq" style={{ background: 'var(--c)' }} /><span className="el">{e.t.title || 'Naamloos'}</span><span className="w">{STATUS[e.t.status]}</span>
          {!e.virt && <i className="edge" onPointerDown={ev => dragEdge(ev, e.t)} />}</div>)}</div>
      </div>
    </div>
    <div className="uren" style={{ height: 24 * H }}>
      <div className="hh">{Array.from({ length: 23 }, (_, i) => <span key={i} style={{ top: (i + 1) * H }}>{hm((i + 1) * 60)}</span>)}</div>
      <div className="grid" ref={grid} style={cols}>{days.map(d => <div key={d} className={`col ${d === t0 && n > 1 ? 'nu' : ''}`} style={{ backgroundSize: `100% ${H}px` }} onPointerDown={create}>
        {columns(evs.filter(e => e.t.start != null && e.date === d)).map(c => <EvBlock key={c.e.t.id + d} {...c} sel={open === c.e.t.id} />)}
        {fresh?.date === d && <div className="ev nieuw" style={{ top: fresh.a / 60 * H + 1, height: (fresh.b - fresh.a) / 60 * H - 3, left: 3, right: 3 }}><b>Nieuw blokje</b><span>{hm(fresh.a)} tot {hm(fresh.b)}</span></div>}
        {d === t0 && <div className="now" style={{ top: now / 60 * H }}><i /></div>}
      </div>)}</div>
    </div>
  </div>;
};

const Month = ({ anchor }: { anchor: string }) => {
  const first = `${anchor.slice(0, 8)}01`, from = monday(first), days = range(from, 42), evs = useVisible(from, days[41]), t0 = today(), small = useSmall();
  const box = useRef<HTMLDivElement>(null), shown = days[35].slice(0, 7) === first.slice(0, 7) ? days : days.slice(0, 35);
  useEffect(() => {
    setLocator({ scroll() {}, at: (x, y) => { const d = (document.elementFromPoint(x, y)?.closest('[data-date]') as HTMLElement | null)?.dataset.date; return d ? { zone: 'dag', date: d, min: 0 } : null; } });
    return () => setLocator(null);
  }, []);
  return <div className="month" ref={box}><div className="mh">{range(from, 7).map(d => <span key={d}>{DK[dow(d)]}</span>)}</div>
    <div className="mg" style={{ gridTemplateRows: `repeat(${shown.length / 7}, minmax(0, 1fr))` }}>{shown.map(d => {
      const list = evs.filter(e => e.virt || !e.t.end ? e.date === d : e.t.date! <= d && e.t.end >= d).sort((a, b) => (a.t.start ?? -1) - (b.t.start ?? -1)), max = small ? 4 : 3;
      return <div key={d} data-date={d} className={`${d.slice(0, 7) !== first.slice(0, 7) ? 'uit' : ''}`}>
        <button className={`day ${d === t0 ? 'on' : ''}`} aria-label={`${dag(d)}, ${list.length} blokjes`} onClick={() => setUi({ mode: 'dag', anchor: d })}><b>{dt(d).getDate()}</b></button>
        <div className={small ? 'dots' : ''}>{list.slice(0, max).map(e => small ? <i key={e.t.id} className="sq" style={{ background: kleur(e.t.project)[0] }} /> :
          <div key={e.t.id} role="button" tabIndex={0} className={`chip ${e.virt ? 'virt' : ''} ${e.t.status === KLAAR ? 'klaar' : ''}`} style={tint(e.t.project)} onPointerDown={ev => e.virt ? startDrag(ev, { onMove() {}, onEnd() {}, onClick: () => openItem(e.t.id) }) : dragMove(ev, e.t)} onKeyDown={ev => { if (ev.key === 'Enter') openItem(e.t.id); }}>
            <span className="el">{e.t.title || 'Naamloos'}</span>{e.t.start != null && <em>{hm(e.t.start)}</em>}</div>)}
          {!small && list.length > max && <button className="meer" onClick={() => setUi({ mode: 'dag', anchor: d })}>nog {list.length - max}</button>}</div>
      </div>;
    })}</div></div>;
};

const Strip = ({ anchor }: { anchor: string }) => {
  const days = range(monday(anchor), 7), evs = useVisible(days[0], days[6]), bars = lanes(evs.filter(e => e.t.start == null), days[0], 7).filter(b => b.row < 3), t0 = today();
  return <div className="strip"><div className="days">{days.map(d => <button key={d} aria-label={dag(d)} aria-pressed={d === anchor} className={`${d === anchor ? 'on' : ''} ${d === t0 ? 'nu' : ''}`} onClick={() => setUi({ anchor: d })}>{DK[dow(d)]}<b>{dt(d).getDate()}</b></button>)}</div>
    {bars.length > 0 && <div className="thin" style={{ height: (Math.max(...bars.map(b => b.row)) + 1) * 13 }}>{bars.map(b => <i key={b.e.t.id + b.e.date} style={{ background: kleur(b.e.t.project)[0], top: b.row * 13, left: `calc(${b.a / 7 * 100}% + 3px)`, width: `calc(${(b.b - b.a + 1) / 7 * 100}% - 6px)` }} />)}</div>}</div>;
};

export const step = (dir: 1 | -1) => { const { mode, anchor } = getUi(); setUi({ anchor: mode === 'dag' ? addDays(anchor, dir) : mode === 'week' ? addDays(anchor, 7 * dir) : addMonths(`${anchor.slice(0, 8)}01`, dir) }); };
export const Agenda = () => {
  const { mode, anchor, area } = useUi(), small = useSmall();
  const days = mode === 'dag' ? [anchor] : small ? range(anchor, 3) : range(monday(anchor), 7);
  const mid = mode === 'week' && !small ? addDays(monday(anchor), 3) : anchor, year = mid.slice(0, 4) === today().slice(0, 4) ? '' : ` ${mid.slice(0, 4)}`;
  const swipe = useRef<{ x: number; y: number } | null>(null);
  return <section className="agenda">
    <header className="bar-top">
      <h1>{mode === 'dag' ? <>{cap(dag(anchor).split(' ')[0])}{!small && <span> {dag(anchor).split(' ').slice(1).join(' ')}</span>}</> : <>{cap(MAANDEN[dt(mid).getMonth()])}{year}{mode === 'week' && !small && <span> week {weekNo(anchor)}</span>}</>}</h1>
      <div className="sp" />
      <div className="ar"><Seg label="Werk of privé" value={area} options={[['alles', 'Alles'], ['werk', 'Werk'], ['prive', 'Privé']]} onChange={v => setUi({ area: v })} /></div>
      <Seg<Mode> label="Weergave" value={mode} options={[['dag', 'Dag'], ['week', small ? '3 dagen' : 'Week'], ['maand', 'Maand']]} onChange={v => setUi({ mode: v })} />
      <div className="row nav-date"><button className="btn ic" aria-label="Vorige" onClick={() => step(-1)}><I n="l" s={16} /></button><button className="btn" onClick={() => setUi({ anchor: today() })}>Vandaag</button><button className="btn ic" aria-label="Volgende" onClick={() => step(1)}><I n="r" s={16} /></button></div>
      {!small && <button className="btn k" onClick={() => setUi({ quick: 'nieuw' })}><I n="plus" s={16} />Nieuw blokje</button>}
    </header>
    {small && mode === 'dag' && <div onTouchStart={e => { swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }} onTouchEnd={e => { const s = swipe.current; if (!s) return; const dx = e.changedTouches[0].clientX - s.x; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - s.y)) setUi({ anchor: addDays(anchor, dx < 0 ? 7 : -7) }); }}><Strip anchor={anchor} /></div>}
    {mode === 'maand' ? <Month anchor={anchor} /> : <DayGrid key={mode + small} days={days} header={!(small && mode === 'dag')} />}
  </section>;
};
