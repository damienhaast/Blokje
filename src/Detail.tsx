import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addDays, cap, diff, dow, dt, duur, hm, kort, nowMin, today } from './dates.ts';
import { freeSlot, geweest, isAfs, KLAAR, laatste, labels, minuten, stap, uid, type Check, type Note, type Repeat, type Task } from './model.ts';
import { addTask, closeItem, del, getData, label, remove, save, setTask, startFocus, stopFocus, toast, useData, useFocus, useUi } from './store.ts';
import { repeatText } from './Quick.tsx';
import { CatKeuze, Datum, Lijst, ProjectKeuze, Tijd } from './Kies.tsx';
import { Box, I, kleur, Pie, Seg, tint, verf } from './ui.tsx';
import { burst, pop, usePresence } from './motion.tsx';

export const useElapsed = () => {
  const f = useFocus(), [, tick] = useState(0);
  useEffect(() => { if (!f) return; const i = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(i); }, [f]);
  return f ? { id: f.id, sec: Math.max(0, Math.floor((Date.now() - f.since) / 1000)) } : null;
};
export const klok = (s: number) => { const h = Math.floor(s / 3600), m = String(Math.floor(s / 60) % 60).padStart(2, '0'), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${m}:${x}` : `${m}:${x}`; };
export const planIn = (t: Task) => {
  const d = getData(), s = freeSlot(d.tasks, t, t.area, d.settings);
  if (!s) return toast('Geen vrije plek gevonden in de komende vier weken');
  const old = { date: t.date, start: t.start, end: t.end };
  setTask(t.id, { ...s, end: null }); toast(`Ingepland: ${kort(s.date)} ${hm(s.start)}`, () => setTask(t.id, old));
};

const Grow = ({ value, onChange, ...p }: { value: string; onChange: (v: string) => void } & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'>) => {
  const r = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { const e = r.current!; e.style.height = '0'; e.style.height = `${e.scrollHeight}px`; }, [value]);
  return <textarea ref={r} rows={1} value={value} onChange={e => onChange(e.target.value)} {...p} />;
};
const Checks = ({ list, onChange }: { list: Check[]; onChange: (c: Check[]) => void }) => {
  const box = useRef<HTMLDivElement>(null);
  const focus = (i: number) => requestAnimationFrame(() => box.current?.querySelectorAll('input')[i]?.focus());
  return <div className="checks" ref={box}>{list.map((c, i) => <div key={c.id} className={c.d ? 'af' : ''}><Box on={c.d} label={c.t || 'Punt'} onClick={() => onChange(list.map(x => x.id === c.id ? { ...x, d: !x.d } : x))} />
    <input value={c.t} aria-label="Punt" placeholder="Punt" onChange={e => onChange(list.map(x => x.id === c.id ? { ...x, t: e.target.value } : x))}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onChange([...list.slice(0, i + 1), { id: uid(), t: '', d: false }, ...list.slice(i + 1)]); focus(i + 1); } if (e.key === 'Backspace' && !c.t) { e.preventDefault(); onChange(list.filter(x => x.id !== c.id)); focus(Math.max(0, i - 1)); } }} />
    <button className="ib" aria-label="Punt verwijderen" onClick={() => onChange(list.filter(x => x.id !== c.id))}><I n="x" s={14} /></button></div>)}
    <button className="add" onClick={() => { onChange([...list, { id: uid(), t: '', d: false }]); focus(list.length); }}><I n="plus" s={16} />Punt toevoegen</button></div>;
};

const REPEATS: [string, string, (t: Task) => Repeat | null][] = [
  ['', 'Niet', () => null], ['dag', 'Elke dag', () => ({ unit: 'dag', n: 1 })], ['werkdag', 'Elke werkdag', () => ({ unit: 'werkdag', n: 1 })],
  ['week', 'Elke week', t => ({ unit: 'week', n: 1, days: [dow(t.date ?? today())] })], ['week2', 'Om de week', t => ({ unit: 'week', n: 2, days: [dow(t.date ?? today())] })],
  ['maand', 'Elke maand', t => ({ unit: 'maand', n: 1, dom: dt(t.date ?? today()).getDate() })],
];
const repKey = (r: Repeat | null) => !r ? '' : r.unit === 'week' ? r.n === 1 ? 'week' : r.n === 2 ? 'week2' : 'eigen' : r.n === 1 ? r.unit : 'eigen';

/** Alles is al bewaard tijdens het typen; dit sluit het blokje en laat dat weten. */
const opslaan = (title: string) => { closeItem(); if (title.trim()) toast('Opgeslagen'); };
const TaskPage = ({ t }: { t: Task }) => {
  const d = useData(), el = useElapsed(), set = (p: Partial<Task>) => setTask(t.id, p), running = el?.id === t.id, total = t.spent + (running ? el.sec : 0), afs = isAfs(t), link = afs && /^https?:\/\/\S+$/i.test(t.waar?.trim() ?? '') ? t.waar!.trim() : null;
  const soort = (v: 'taak' | 'afspraak') => { if ((v === 'afspraak') === afs) return; if (running) stopFocus(); set(v === 'afspraak' ? { soort: v } : { soort: null, status: 0 }); };

  return <>
    <div className="dh"><Seg<'taak' | 'afspraak'> label="Soort" value={afs ? 'afspraak' : 'taak'} options={[['taak', 'Taak'], ['afspraak', 'Afspraak']]} onChange={soort} />{afs && geweest(t) && <span className="mut">Geweest</span>}{!afs && total > 0 && <span className="mut num">{running ? klok(total) : duur(Math.max(1, total / 60))} gewerkt</span>}<div className="sp" />
      {!afs && t.status !== KLAAR && <button className={`ib ${running ? 'loopt' : ''}`} aria-label={running ? 'Timer pauzeren' : 'Timer starten'} title={running ? 'Pauzeer de timer' : 'Start de timer'} onClick={() => running ? stopFocus() : startFocus(t.id)}><I n={running ? 'pause' : 'play'} s={17} /></button>}
      <button className="ib" aria-label="Blokje verwijderen" title="Verwijderen" onClick={() => { closeItem(); del(t.id); }}><I n="bin" /></button><button className="ib" aria-label="Sluiten" onClick={closeItem}><I n="x" /></button></div>
    <div className="scroll">
      <Grow value={t.title} onChange={v => set({ title: v.replace(/\n/g, '') })} className="titel" spellCheck={false} placeholder="Naam van je blokje" aria-label="Naam" autoFocus={!t.title} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      {afs ? <div className="st" /> : <div className="st" role="group" aria-label="Status">{labels(d.settings).map(({ k }) => <button key={k} aria-pressed={stap(t.status, d.settings) === k} className={`pill ${stap(t.status, d.settings) === k ? verf(k) : 'off'}`} onClick={e => { pop(e.currentTarget); if (k === KLAAR && t.status !== KLAAR) burst(e.currentTarget, kleur(t)[0]); set({ status: k }); }}><Pie k={k} /><span className="el">{label(k)}</span></button>)}</div>}
      <div className="pp"><span>Categorie</span><CatKeuze value={t.area} onChange={area => set({ area, project: d.pr.get(t.project ?? '')?.area === area ? t.project : null })} />
        <span>Project</span><ProjectKeuze cls="" value={t.project} onChange={project => set({ project })} />
        <span>Datum</span><div className="row"><Datum label="Datum" value={t.date} onChange={v => set(v ? { date: v, end: t.end && t.date ? addDays(v, diff(t.date, t.end)) : null } : { date: null, start: null, end: null, repeat: null })} />{t.date ? <button className="ib" aria-label="Datum wissen" onClick={() => set({ date: null, start: null, end: null, repeat: null })}><I n="x" s={14} /></button> : <button className="btn" onClick={() => planIn(t)}><I n="spark" s={15} />Eerste vrije plek</button>}</div>
        {t.date && <><span>Tijd</span><div className="row"><Tijd label="Begintijd" value={t.start} near={Math.max(d.settings.dayStart, t.date === today() ? nowMin() : 0)} onChange={start => set({ start })} />{t.start != null ? <><span className="mut">tot</span><Tijd label="Eindtijd" value={Math.min(1440, t.start + minuten(t))} valid={v => (v || 1440) > t.start!} hint={`Kies een tijd na ${hm(t.start)}.`} onChange={v => set({ dur: ((v || 1440) - t.start!) / 30 })} /><button className="ib" aria-label="Tijd wissen" onClick={() => set({ start: null })}><I n="x" s={14} /></button></> : null}</div></>}
        {t.date && t.start == null && <><span>Tot en met</span><Datum label="Einddatum" min={t.date} value={t.end} empty="Eén dag" none="Eén dag" onChange={end => set({ end })} /></>}
        {afs && <><span>Waar</span><div className="row"><input className="veld tekstveld" value={t.waar ?? ''} aria-label="Waar" placeholder="Plek of link" maxLength={500} onChange={e => set({ waar: e.target.value })} />{link && <a className="btn sm" href={link} target="_blank" rel="noreferrer">Open</a>}</div>
          <span>Met</span><input className="veld tekstveld" value={t.met ?? ''} aria-label="Met wie" placeholder="Met wie" maxLength={200} onChange={e => set({ met: e.target.value })} /></>}
        <span>Duur</span><div className="row"><button className="ib rand" aria-label="Korter" disabled={minuten(t) <= 15} onClick={() => set({ dur: (Math.ceil(minuten(t) / 15) - 1) / 2 })}>−</button><b className="num duur">{duur(minuten(t))}</b><button className="ib rand" aria-label="Langer" disabled={minuten(t) >= 1440 - (t.start ?? 0)} onClick={() => set({ dur: (Math.floor(minuten(t) / 15) + 1) / 2 })}>+</button></div>
        {!t.repeat && t.deadline && <><span>Oude deadline</span><div className="row"><b className="num duur">{kort(t.deadline)}</b><button className="ib" aria-label="Oude deadline wissen" onClick={() => set({ deadline: null })}><I n="x" s={14} /></button></div></>}
        {t.date && <><span>Herhalen</span><Lijst label="Herhalen" value={repKey(t.repeat)} options={[...(repKey(t.repeat) === 'eigen' ? [['eigen', cap(repeatText(t.repeat!))] as [string, string]] : []), ...REPEATS.map(r => [r[0], r[1]] as [string, string])]} onChange={v => { const r = REPEATS.find(x => x[0] === v); if (r) set({ repeat: r[2](t) }); }} /></>}
        {t.repeat?.unit === 'week' && <><span /><div className="wd" role="group" aria-label="Dagen">{[1, 2, 3, 4, 5, 6, 0].map(x => { const on = t.repeat!.days?.includes(x) ?? false; return <button key={x} aria-pressed={on} className={on ? 'on' : ''} onClick={() => { const days = on ? t.repeat!.days!.filter(y => y !== x) : [...(t.repeat!.days ?? []), x]; if (days.length) set({ repeat: { ...t.repeat!, days } }); }}>{['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'][x]}</button>; })}</div></>}
        {t.repeat && t.date && <><span>Laatste keer</span><Datum label="Laatste keer" min={t.date} value={laatste(t)} empty="Geen einde" none="Geen einde" onChange={deadline => set({ deadline })} /></>}
      </div>
      <Grow value={t.note} onChange={v => set({ note: v })} className="note" placeholder="Notities" aria-label="Notities" />
      <Checks list={t.checks} onChange={checks => set({ checks })} />
    </div>
    <div className="df"><button className="btn big k" onClick={() => opslaan(t.title)}>Opslaan</button></div>
  </>;
};

const NotePage = ({ n }: { n: Note }) => {
  const set = (p: Partial<Note>) => save('note', { ...n, ...p } as Note);
  return <><div className="dh"><ProjectKeuze value={n.project} onChange={project => set({ project })} /><div className="sp" /><button className="ib" aria-label="Notitie verwijderen" onClick={() => { closeItem(); del(n.id, 'Notitie'); }}><I n="bin" /></button><button className="ib" aria-label="Sluiten" onClick={closeItem}><I n="x" /></button></div>
    <div className="scroll"><Grow value={n.title} onChange={v => set({ title: v.replace(/\n/g, '') })} className="titel" spellCheck={false} placeholder="Titel" aria-label="Titel" autoFocus={!n.title} />
      <Grow value={n.note} onChange={v => set({ note: v })} className="note groot" placeholder="Tekst" aria-label="Tekst" /><Checks list={n.checks} onChange={checks => set({ checks })} />
      <button className="add" onClick={() => { const t = addTask({ title: n.title, note: n.note, checks: n.checks, project: n.project }); remove(n.id); closeItem(); toast(`${t.title || 'Notitie'} is nu een blokje`, () => { remove(t.id); save('note', n); }); }}><I n="task" s={16} />Maak er een blokje van</button></div>
    <div className="df"><button className="btn big k" onClick={() => opslaan(n.title)}>Opslaan</button></div></>;
};

export const Detail = () => {
  const { open } = useUi(), d = useData(), t = open ? d.byId.get(open) : undefined, n = open && !t ? d.notes.find(x => x.id === open) : undefined;
  const panel = useRef<HTMLElement>(null), drag = useRef(0);
  // Een blokje dat leeg bleef hoeft niet te blijven staan.
  useEffect(() => { if (!open) return; return () => { const x = getData().byId.get(open) ?? getData().notes.find(y => y.id === open); if (x && !x.title && !x.note && !x.checks.length) remove(open); }; }, [open]);
  const [shown, leaving] = usePresence(t || n ? { t, n } : null);
  if (!shown) return null;
  const st = shown.t, sn = shown.n;
  return <><div className={`scrim ${leaving ? 'uit' : ''}`} onClick={closeItem} /><div className={`paneel ${leaving ? 'uit' : ''}`} inert={leaving}><aside className="detail" ref={panel} aria-label="Open blokje" style={st ? tint(st) : undefined}>
    <div className="grabber" onTouchStart={e => { drag.current = e.touches[0].clientY; }} onTouchMove={e => { panel.current!.style.transition = 'none'; panel.current!.style.transform = `translateY(${Math.max(0, e.touches[0].clientY - drag.current)}px)`; }} onTouchEnd={e => { const far = e.changedTouches[0].clientY - drag.current > 90; panel.current!.style.transition = ''; panel.current!.style.transform = ''; if (far) closeItem(); }} />
    {st ? <TaskPage key={st.id} t={st} /> : <NotePage key={sn!.id} n={sn!} />}</aside></div></>;
};
