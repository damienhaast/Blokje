import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { addDays, addMonths, cap, dag, diff, DK, dt, hm, kort, MAANDEN, monday, range, today } from './dates.ts';
import type { Project } from './model.ts';
import { useData } from './store.ts';
import { I, Sq } from './ui.tsx';

const phone = () => matchMedia('(max-width: 860px)').matches;
/** Een knop met een paneeltje: op de pc naast de knop, op de telefoon van onderen. Sluit met Esc, terug of een tik ernaast. */
const Pop = ({ label, text, cls = '', w = 300, h, children }: { label: string; text: ReactNode; cls?: string; w?: number; h: number; children: (close: () => void) => ReactNode }) => {
  const id = useId(), btn = useRef<HTMLButtonElement>(null), pan = useRef<HTMLDivElement>(null), [n, setN] = useState(0);
  const open = (e: React.ToggleEvent) => {
    if (e.newState !== 'open') return;
    flushSync(() => setN(x => x + 1));
    const r = btn.current!.getBoundingClientRect(), s = pan.current!.style, small = phone();
    s.top = small ? '' : `${Math.max(12, Math.min(r.bottom + 6, innerHeight - h - 12))}px`;
    s.left = small ? '' : `${Math.max(12, Math.min(r.left - 6, innerWidth - w - 12))}px`; s.width = small ? '' : `${w}px`;
  };
  const shown = (e: React.ToggleEvent) => { if (e.newState === 'open') (pan.current?.querySelector<HTMLElement>('[data-start]') ?? pan.current?.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true }); };
  // Pijltjes lopen door de keuzes; de lijst zegt zelf hoeveel er naast elkaar staan.
  const key = (e: React.KeyboardEvent) => {
    if (!e.key.startsWith('Arrow')) return;
    const box = (e.target as HTMLElement).closest<HTMLElement>('[data-rij]'); if (!box) return;
    const all = [...box.querySelectorAll<HTMLButtonElement>('button')], i = all.indexOf(e.target as HTMLButtonElement), row = Number(box.dataset.rij);
    const to = all[i + ({ ArrowUp: -row, ArrowDown: row, ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0)];
    e.preventDefault(); if (to && !to.disabled) to.focus();
  };
  return <><button ref={btn} type="button" className={`veld ${cls}`} aria-label={label} aria-haspopup="dialog" popoverTarget={id}>{text}</button>
    <div ref={pan} id={id} popover="auto" role="dialog" aria-label={label} className="kies" onBeforeToggle={open} onToggle={shown} onKeyDown={key}>{n > 0 && <div key={n}>{children(() => { pan.current?.hidePopover(); btn.current?.focus(); })}</div>}</div></>;
};

type Opt<T> = [T, ReactNode, string?];
export const Lijst = <T extends string | number | null>({ value, options, onChange, label, text, cls }: { value: T; options: Opt<T>[]; onChange: (v: T) => void; label: string; text?: ReactNode; cls?: string }) =>
  <Pop label={label} cls={cls} w={240} h={Math.min(380, options.length * 40 + 60)} text={<><span className="el">{text ?? options.find(o => o[0] === value)?.[1]}</span><I n="down" s={15} /></>}>{close => <Rol><div className="keuzes" data-rij={1} role="listbox" aria-label={label}>{options.map(([v, l, group], i) =>
    <span key={String(v)}>{group && options[i - 1]?.[2] !== group && <small className="mut">{group}</small>}<button type="button" role="option" aria-selected={v === value} data-start={v === value ? '' : undefined} onClick={() => { onChange(v); close(); }}>{l}<div className="sp" />{v === value && <I n="ok" s={16} />}</button></span>)}</div></Rol>}</Pop>;
export const ProjectKeuze = ({ value, onChange, projects }: { value: string | null; onChange: (v: string | null) => void; projects: Project[] }) =>
  <Lijst<string | null> label="Project" cls="quiet" value={projects.some(p => p.id === value) ? value : null} onChange={onChange} text={projects.find(p => p.id === value)?.name ?? 'Geen project'}
    options={[[null, <><Sq p={null} />Geen project</>], ...(['werk', 'prive'] as const).flatMap(a => projects.filter(p => p.area === a).map(p => [p.id, <><Sq p={p.id} /><span className="el">{p.name || 'Naamloos'}</span></>, a === 'werk' ? 'Werk' : 'Privé'] as Opt<string | null>))]} />;

/** Scrolt meteen naar wat gekozen is. */
const Rol = ({ children }: { children: ReactNode }) => {
  const r = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const id = requestAnimationFrame(() => { const b = r.current!, s = b.querySelector<HTMLElement>('[data-start]'); if (s) b.scrollTop = s.getBoundingClientRect().top - b.getBoundingClientRect().top + b.scrollTop - b.clientHeight / 2 + 20; }); return () => cancelAnimationFrame(id); }, []);
  return <div className="krol" ref={r}>{children}</div>;
};

export const Datum = ({ value, onChange, label, min, empty = 'Kies een dag', none = 'Geen datum' }: { value: string | null; onChange: (v: string | null) => void; label: string; min?: string; empty?: string; none?: string }) =>
  <Pop label={label} w={328} h={400} cls={value ? '' : 'leeg'} text={value ? cap(kort(value)) + (value.slice(0, 4) === today().slice(0, 4) || Math.abs(diff(today(), value)) < 2 ? '' : ` ${value.slice(0, 4)}`) : empty}>{close => <Kalender value={value} min={min} none={none} onChange={v => { onChange(v); close(); }} />}</Pop>;
const Kalender = ({ value, onChange, min, none }: { value: string | null; onChange: (v: string | null) => void; min?: string; none: string }) => {
  const d = useData(), t0 = today(), [m, setM] = useState(`${(value ?? (min && min > t0 ? min : t0)).slice(0, 8)}01`), [dir, setDir] = useState(0);
  const go = (n: 1 | -1) => { setDir(n); setM(addMonths(m, n)); }, days = range(monday(m), 42), busy = new Set(d.tasks.filter(t => t.date).map(t => t.date));
  const quick = ([['Vandaag', t0], ['Morgen', addDays(t0, 1)], ['Maandag', addDays(monday(t0), 7)]] as const).filter(([, x]) => !min || x >= min);
  return <div className="kal"><div className="row"><b>{cap(MAANDEN[dt(m).getMonth()])} <span className="mut">{m.slice(0, 4)}</span></b><div className="sp" /><button type="button" className="ib" aria-label="Vorige maand" onClick={() => go(-1)}><I n="l" s={17} /></button><button type="button" className="ib" aria-label="Volgende maand" onClick={() => go(1)}><I n="r" s={17} /></button></div>
    <div className="kd" aria-hidden>{[1, 2, 3, 4, 5, 6, 0].map(x => <span key={x}>{DK[x]}</span>)}</div>
    <div className="kg" key={m} data-rij={7} style={{ '--d': dir } as React.CSSProperties}>{days.map(x => <button type="button" key={x} disabled={!!min && x < min} aria-label={dag(x)} aria-pressed={x === value} data-start={x === (value ?? t0) ? '' : undefined} className={`${x === value ? 'on' : ''} ${x === t0 ? 'nu' : ''} ${x.slice(0, 7) !== m.slice(0, 7) ? 'ver' : ''}`} onClick={() => onChange(x)}>{dt(x).getDate()}{busy.has(x) && <i />}</button>)}</div>
    <div className="snel">{quick.map(([l, x]) => <button type="button" key={l} onClick={() => onChange(x)}>{l}</button>)}{value && <button type="button" className="mut" onClick={() => onChange(null)}>{none}</button>}</div></div>;
};

const leesTijd = (s: string) => { const m = s.trim().match(/^(\d{1,2})(?:[:.u ]?(\d{2}))?u?$/); if (!m) return null; const v = +m[1] * 60 + +(m[2] ?? 0); return +m[1] < 24 && +(m[2] ?? 0) < 60 ? v : null; };
export const Tijd = ({ value, onChange, label, from = 0, to = 1439, step = 15, near = 540 }: { value: number | null; onChange: (v: number | null) => void; label: string; from?: number; to?: number; step?: number; near?: number }) =>
  <Pop label={label} w={264} h={340} cls={value == null ? 'leeg' : 'num'} text={value == null ? 'Hele dag' : hm(value)}>{close => <Klok value={value} from={from} to={to} step={step} near={near} onChange={v => { onChange(v); close(); }} />}</Pop>;
const Klok = ({ value, onChange, from, to, step, near }: { value: number | null; onChange: (v: number) => void; from: number; to: number; step: number; near: number }) => {
  const [q, setQ] = useState(value == null ? '' : hm(value)), v = leesTijd(q), ok = v != null && v >= from && v <= to && v % (step === 30 ? 30 : 1) === 0, start = Math.round((value ?? near) / step) * step;
  return <div className="klok"><form className="row" onSubmit={e => { e.preventDefault(); if (ok) onChange(v); }}><input value={q} onChange={e => setQ(e.target.value)} onFocus={e => e.target.select()} inputMode="numeric" placeholder="Bijvoorbeeld 9:40" aria-label="Typ een tijd" autoComplete="off" maxLength={5} /><button className="btn sm k" disabled={!ok}>Kies</button></form>
    <Rol><div className="tijden" data-rij={60 / step} style={{ gridTemplateColumns: `repeat(${60 / step},1fr)` }}>{Array.from({ length: 1440 / step }, (_, i) => i * step).map(x => <button type="button" key={x} disabled={x < from || x > to} aria-pressed={x === value} className={x === value ? 'on' : ''} data-start={x === start ? '' : undefined} onClick={() => onChange(x)}>{hm(x)}</button>)}</div></Rol></div>;
};

// ---- Een vraag met ja of nee, in plaats van het venster van de browser
type Ask = { title: string; text: string; yes: string; no?: string; red?: boolean; done: (ok: boolean) => void };
let ask: Ask | null = null; const subs = new Set<() => void>(); const put = (a: Ask | null) => { ask = a; subs.forEach(f => f()); };
export const vraag = (a: Omit<Ask, 'done'>) => new Promise<boolean>(res => { ask?.done(false); put({ ...a, done: res }); });
export const Vraag = () => {
  const now = useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => ask), dlg = useRef<HTMLDialogElement>(null), last = useRef<Ask | null>(null);
  if (now) last.current = now;
  useLayoutEffect(() => { if (now && !dlg.current?.open) dlg.current?.showModal(); if (!now) dlg.current?.close(); }, [now]);
  const end = (ok: boolean) => { const a = ask; put(null); a?.done(ok); }, a = last.current;
  return <dialog ref={dlg} className="quick vraag" role="alertdialog" aria-labelledby="vr-t" aria-describedby="vr-p" onClose={() => { if (ask) end(false); }} onClick={e => { if (e.target === dlg.current) end(false); }}>{a && <div><h2 id="vr-t">{a.title}</h2><p id="vr-p" className="mut">{a.text}</p><div className="row"><button className="btn big" autoFocus onClick={() => end(false)}>{a.no ?? 'Annuleer'}</button><button className={`btn big k ${a.red ? 'gevaar' : ''}`} onClick={() => end(true)}>{a.yes}</button></div></div>}</dialog>;
};
