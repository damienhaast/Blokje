import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { addDays, addMonths, cap, dag, diff, DK, dt, hm, kort, MAANDEN, monday, range, today } from './dates.ts';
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
export const ProjectKeuze = ({ value, onChange, cls = 'quiet' }: { value: string | null; onChange: (v: string | null) => void; cls?: string }) => {
  const { projects, cats, pr } = useData(), p = pr.get(value ?? '');
  return <Lijst<string | null> label="Project" cls={`${cls} ${p ? '' : 'leeg'}`} value={p ? p.id : null} onChange={onChange} text={p ? <><Sq p={p.id} />{p.name || 'Naamloos'}</> : 'Geen project'}
    options={[[null, 'Geen project'], ...cats.flatMap(c => projects.filter(x => x.area === c.id).map(x => [x.id, <><Sq p={x.id} /><span className="el">{x.name || 'Naamloos'}</span></>, c.name] as Opt<string | null>))]} />;
};
export const CatKeuze = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => {
  const { cats, cat } = useData(), dot = (id: string, name: string) => <><Sq p={{ project: null, area: id }} /><span className="el">{name}</span></>;
  return <Lijst label="Categorie" value={value} text={cat.has(value) ? dot(value, cat.get(value)!.name) : 'Kies'} options={cats.map(c => [c.id, dot(c.id, c.name)] as Opt<string>)} onChange={onChange} />;
};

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
type TijdP = { value: number | null; onChange: (v: number) => void; label: string; near?: number; valid?: (v: number) => boolean; hint?: string };
export const Tijd = ({ value, label, ...p }: TijdP) =>
  <Pop label={label} w={264} h={330} cls={value == null ? 'leeg' : 'num'} text={value == null ? 'Hele dag' : hm(value % 1440)}>{close => <Klok value={value} label={label} {...p} close={close} />}</Pop>;
const RIJ = 40;
/** Een draaiwiel: veeg, scrol, tik of gebruik de pijltjes. */
const Wiel = ({ n, value, onChange, label, start }: { n: number; value: number; onChange: (v: number) => void; label: string; start?: boolean }) => {
  const r = useRef<HTMLDivElement>(null), rust = useRef(0), nu = useRef(value), zelf = useRef(false); nu.current = value;
  const naar = (i: number, smooth = true) => r.current?.scrollTo({ top: Math.max(0, Math.min(n - 1, i)) * RIJ, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
  useLayoutEffect(() => { const e = r.current!; if (Math.round(e.scrollTop / RIJ) !== value && !zelf.current) naar(value, false); zelf.current = false; }, [value]);
  // Zolang het paneel nog dicht is kan er niet gescrold worden: zet het wiel goed zodra het zichtbaar is.
  useEffect(() => { const o = new ResizeObserver(() => naar(nu.current, false)); o.observe(r.current!); return () => { o.disconnect(); clearTimeout(rust.current); }; }, []);
  const lees = () => { clearTimeout(rust.current); rust.current = window.setTimeout(() => { const i = Math.max(0, Math.min(n - 1, Math.round((r.current?.scrollTop ?? 0) / RIJ))); if (i !== nu.current) { zelf.current = true; onChange(i); } }, 90); };
  return <div ref={r} className="wiel" role="spinbutton" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={value} data-start={start ? '' : undefined} onScroll={lees}
    onKeyDown={e => { const s = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key]; if (s) { e.preventDefault(); e.stopPropagation(); onChange((value + s + n) % n); } }}>
    {Array.from({ length: n }, (_, i) => <span key={i} className={i === value ? 'on' : ''} onClick={() => naar(i)}>{String(i).padStart(2, '0')}</span>)}</div>;
};
const Klok = ({ value, onChange, near = 540, valid = () => true, hint, close, label }: TijdP & { close: () => void }) => {
  const [v, setV] = useState((value ?? Math.min(1435, Math.ceil(near / 5) * 5)) % 1440), [q, setQ] = useState<string | null>(null);
  const typed = q == null ? v : leesTijd(q), ok = typed != null && valid(typed);
  const kies = (x: number) => { setQ(null); setV(x); if (valid(x)) onChange(x); };
  return <div className="klok"><form className="row" onSubmit={e => { e.preventDefault(); if (ok) { onChange(typed); close(); } }}><input value={q ?? hm(v)} onChange={e => { setQ(e.target.value); const x = leesTijd(e.target.value); if (x != null && e.target.value.replace(/\D/g, '').length === 4) kies(x); }} onFocus={e => e.target.select()} inputMode="numeric" aria-label={`${label} typen`} aria-invalid={!ok} autoComplete="off" maxLength={5} /><button className="btn sm k" disabled={!ok}>Klaar</button></form>
    <div className="wielen"><Wiel n={24} label="Uur" value={Math.floor(v / 60)} onChange={h => kies(h * 60 + v % 60)} start /><b aria-hidden>:</b><Wiel n={60} label="Minuten" value={v % 60} onChange={m => kies(Math.floor(v / 60) * 60 + m)} /></div>
    {!ok && hint && <p className="fout" role="alert">{hint}</p>}</div>;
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
