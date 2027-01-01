import { useRef, type ReactNode } from 'react';
import { GRIJS, isAfs, KLEUR, minuten, stap, type Task } from './model.ts';
import { getData, label, setUi, useData, useUi } from './store.ts';
import { Lijst } from './Kies.tsx';
import { duur } from './dates.ts';
import { P } from './iconen.ts';
import { burst, pop, Thumb } from './motion.tsx';
export { Thumb };

export type IconName = keyof typeof P;
export const I = ({ n, s = 18, cls }: { n: IconName; s?: number; cls?: string }) => <svg className={cls} width={s} height={s} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d={P[n]} /></svg>;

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
