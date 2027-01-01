import { useRef, type ReactNode } from 'react';
import { GRIJS, isAfs, KLEUR, minuten, stap, type Task } from './model.ts';
import { getData, label, setUi, useData, useUi } from './store.ts';
import { Lijst } from './Kies.tsx';
import { duur } from './dates.ts';
import { burst, pop, Thumb } from './motion.tsx';
export { Thumb };

const P = {
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1.100 1.100M17.300 17.300l1.100 1.100M5.600 18.400l1.100-1.100M17.300 6.700l1.100-1.100" /></>,
  cal: <><rect x="3.500" y="5" width="17" height="15.500" rx="4" /><path d="M3.500 10h17M8 3v4M16 3v4" /></>,
  task: <><rect x="3.500" y="3.500" width="17" height="17" rx="5" /><path d="m8 12.200 2.800 2.800L16 9.500" /></>,
  note: <><path d="M7.500 3.500h6L19.500 9v8.500a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3v-11a3 3 0 0 1 3-3z" /><path d="M8.500 12.500h7M8.500 16h4.500" /></>,
  search: <><circle cx="11" cy="11" r="6.500" /><path d="m16 16 4 4" /></>, plus: <path d="M12 5v14M5 12h14" />, l: <path d="m14.500 6-6 6 6 6" />, r: <path d="m9.500 6 6 6-6 6" />, x: <path d="m6.500 6.500 11 11M17.500 6.500l-11 11" />,
  gear: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  inbox: <path d="M3.500 13 6 5.500h12L20.500 13v3.500a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3zM3.500 13H8l1.500 2.500h5L16 13h4.500" />,
  play: <path d="M8 5.500v13l10.500-6.500z" fill="currentColor" />, pause: <path d="M8.500 6v12M15.500 6v12" strokeWidth="3" />,
  rep: <path d="M5 11a7 7 0 0 1 12-4l2 2M19 5v4h-4M19 13a7 7 0 0 1-12 4l-2-2M5 19v-4h4" />,
  flame: <path d="M12 3.500c1 3.500 5.500 5 5.500 10a5.500 5.500 0 0 1-11 0c0-2 1-3 2-4 .5 1.500 1.500 2 2 2 .5-3 0-5 1.500-8z" />,
  chart: <path d="M6 19v-6M12 19V5M18 19v-9" />, bin: <path d="M5 7h14M10 7V4.500h4V7M7 7l.8 11a2 2 0 0 0 2 1.800h4.400a2 2 0 0 0 2-1.800L17 7" />,
  down: <path d="m7 10 5 5 5-5" />, filter: <><path d="M4 7.500h16M7 12h10M10 16.500h4" /></>,
 ok: <path d="m5.500 12.500 4.200 4.200 8.800-9.400" />, rijen: <><rect x="4" y="5" width="16" height="5.500" rx="2" /><rect x="4" y="13.500" width="16" height="5.500" rx="2" /></>, kolommen: <><rect x="4" y="4.500" width="6.500" height="15" rx="2" /><rect x="13.500" y="4.500" width="6.500" height="10" rx="2" /></>,
  pen: <path d="m5 19 .8-3.800L15.500 5.500a2 2 0 0 1 3 3L8.800 18.200z" />, key: <><circle cx="8.500" cy="14.500" r="4" /><path d="m11.500 11.500 7-7M15.500 7.500l2.500 2.500" /></>, out: <path d="M10 4.500H8a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h2M14.500 8.500 18.500 12l-4 3.500M18 12H10" />,
  afs: <><circle cx="9" cy="8.500" r="3.200" /><path d="M3.500 19c0-3.200 2.300-5.200 5.500-5.200s5.500 2 5.500 5.200M15.500 5.600a3.200 3.200 0 0 1 0 5.800M17.500 14.300c1.900.8 3 2.400 3 4.700" /></>,
  spark: <path d="M12 4v5M12 15v5M4 12h5M15 12h5" />, menu: <path d="M5 8h14M5 16h14" />,
};
export type IconName = keyof typeof P;
export const I = ({ n, s = 18, cls }: { n: IconName; s?: number; cls?: string }) => <svg className={cls} width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{P[n]}</svg>;

const PIE = ['', 'M8 8V3.600A4.400 4.400 0 0 1 12.400 8z', 'M8 3.600a4.400 4.400 0 0 1 0 8.800z', 'M8 8V3.600A4.400 4.400 0 1 1 3.600 8z'];
export const Pie = ({ k, s = 15 }: { k: number; s?: number }) => <svg width={s} height={s} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
  <circle cx="8" cy="8" r="6.600" fill="currentColor" fillOpacity=".14" />{k === 4 ? <path d="m5.300 8.200 2 2 3.500-4" strokeLinecap="round" strokeLinejoin="round" /> : k > 4 ? <circle cx="8" cy="8" r="2.600" fill="currentColor" stroke="none" /> : PIE[k] && <path d={PIE[k]} fill="currentColor" stroke="none" />}</svg>;
/** De kleur van een label; eigen labels wisselen door vier extra kleuren. */
export const verf = (k: number) => `s${k > 4 ? 5 + (k - 5) % 4 : k}`;
export const Pill = ({ k: was }: { k: number }) => { const k = stap(was, getData().settings); return <span className={`pill ${verf(k)}`}><Pie k={k} /><span className="el">{label(k)}</span></span>; };
export const Logo = ({ s = 28 }: { s?: number }) => <svg width={s} height={s} viewBox="0 0 26 26" aria-hidden><path d="M0 13C0 3 3 0 13 0s13 3 13 13-3 13-13 13S0 23 0 13z" fill="var(--ink)" /><rect x="6.500" y="6.500" width="5.800" height="13" rx="2.200" fill="var(--inv)" /><rect x="13.700" y="13.700" width="5.800" height="5.800" rx="2.200" fill="var(--inv)" /></svg>;
export const Tick = () => <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="var(--inv)" strokeWidth="2" strokeLinecap="round" aria-hidden><path pathLength="1" d="m2.500 6.500 2.200 2.200 4.800-5.200" /></svg>;
export const Box = ({ on, label, onClick, c = 'var(--ink)' }: { on: boolean; label: string; onClick: () => void; c?: string }) => <button className={`bx ${on ? 'v' : ''}`} role="checkbox" aria-checked={on} aria-label={label} onClick={e => { e.stopPropagation(); pop(e.currentTarget); if (!on) burst(e.currentTarget, c); onClick(); }}><Tick /></button>;

/** Staat op de plek van het vinkje: een afspraak vink je niet af. */
export const AfsMerk = ({ t }: { t: Task }) => <span className="am" style={tint(t)} title="Afspraak"><I n="afs" s={15} /></span>;
export const klas = (t: Pick<Task, 'soort'>) => isAfs(t) ? 'afs' : '';

export const Dur = ({ t }: { t: Pick<Task, 'dur'> }) => <span className="dur num">{duur(minuten(t))}</span>;
// Elke kleur heeft een lichte en een donkere vorm; de browser kiest.
const PAINT = KLEUR.map(([c, bg, fg]) => [`light-dark(${c}, color-mix(in oklab, ${c} 88%, #fff))`, `light-dark(${bg}, color-mix(in oklab, ${c} 27%, #1d1e21))`, `light-dark(${fg}, color-mix(in oklab, ${c} 38%, #fff))`]);
export const paint = (i: number) => { const [c, bg, fg] = PAINT[i] ?? PAINT[GRIJS]; return { '--c': c, '--bg': bg, '--fg': fg } as React.CSSProperties; };
/** De kleur komt altijd van de categorie. Een project-id, of iets met een project en een categorie. */
type Plek = string | null | { project: string | null; area?: string };
const nr = (x: Plek, d = getData()) => { const o = x && typeof x === 'object' ? x : { project: x as string | null, area: undefined }; return d.cat.get(d.pr.get(o.project ?? '')?.area ?? o.area ?? '')?.color ?? GRIJS; };
export const kleur = (x: Plek) => PAINT[nr(x)] ?? PAINT[GRIJS];
export const tint = (x: Plek) => paint(nr(x));
/** Hoe heet de plek waar dit bij hoort? */
export const plek = (x: { project: string | null; area?: string }, d = getData()) => d.pr.get(x.project ?? '')?.name || d.cat.get(x.area ?? '')?.name || 'Geen project';
/** Een vierkantje voor een project, een rondje voor een categorie. */
export const Sq = ({ p }: { p: Plek }) => <i className={`sq ${p && typeof p === 'object' && p.area && !getData().pr.has(p.project ?? '') ? 'rond' : ''}`} style={{ background: kleur(p)[0] }} />;
export const Seg = <T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) =>
  <div className="seg" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} aria-pressed={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}<Thumb /></div>;
export const AreaSeg = () => {
  const { area } = useUi(), { cats } = useData(), opts: [string, string][] = [['alles', 'Alles'], ...cats.map(c => [c.id, c.name] as [string, string])];
  // Een ander filter kiezen sluit de pagina van één categorie.
  const kies = (area: string) => setUi({ area, cat: null });
  return opts.length <= 3 ? <Seg label="Categorie" value={area} options={opts} onChange={kies} />
    : <Lijst label="Categorie bekijken" cls="filter" value={area} options={opts.map(([v, l]) => [v, v === 'alles' ? 'Alles' : <><Sq p={{ project: null, area: v }} /><span className="el">{l}</span></>] as [string, ReactNode])} onChange={kies} />;
};
const catName = (id: string) => getData().cat.get(id)?.name;
/** Eén knop met de keuzes erachter, voor kleine schermen. */
export const Menu = ({ children }: { children: ReactNode }) => {
  const { area } = useUi(), pan = useRef<HTMLDivElement>(null);
  return <><button className={`btn ic men ${area === 'alles' ? '' : 'aan'}`} popoverTarget="men" aria-label="Weergave en filter">{area !== 'alles' && catName(area)}<I n="filter" s={19} /></button>
    <div id="men" popover="auto" ref={pan} className="menu" onClick={e => { if ((e.target as HTMLElement).closest('.seg button')) setTimeout(() => pan.current?.hidePopover(), 200); }}>{children}</div></>;
};
/** Lege bak: een blokje dat op zijn plek valt. */
export const Planned = () => <div className="gepland"><div className="vak" aria-hidden><i /><i /><i /></div><b>Alles heeft een plek</b><button className="btn sm" onClick={() => setUi({ quick: 'nieuw' })}><I n="plus" s={15} />Taak toevoegen</button></div>;
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><b>{title}</b>{children && <p>{children}</p>}</div>;
