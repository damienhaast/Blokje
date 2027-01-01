import { useEffect, useRef, useState } from 'react';
import { addDays, cap, dag, diff, dt, duur, hm, kort, monday, nowMin, today, weekNo } from './dates.ts';
import { geweest, isAfs, isLate, KLAAR, labels, stap, VOORAF, minuten, occurrences, type Note, STATUS, telling, type Task, uid } from './model.ts';
import { addTask, del, exportAll, getUi, go, importAll, label, naamLabel, nieuwLabel, openItem, save, setRemind, setTask, setUi, standaard, startFocus, stopFocus, toast, useData, useUi, wisLabel } from './store.ts';
import { canNotify, disablePush, enablePush, useSync } from './sync.ts';
import { AccountCard } from './Account.tsx';
import { CatGroep, editCat, editProject, newCat } from './Project.tsx';
import { RoutinesVandaag } from './Routines.tsx';
import { Bord, naarVandaag, type Kolom } from './Bord.tsx';
import { Lijst, Tijd, vraag } from './Kies.tsx';
import { klok, planIn, useElapsed } from './Detail.tsx';
import { herhaalt } from './Quick.tsx';
import { useMin, useSmall, waarKort } from './Agenda.tsx';
import { Fold, useFold, useLeaving } from './motion.tsx';
import { AfsMerk, Box, Dur, Empty, I, klas, kleur, Logo, Menu, AreaSeg, Pie, Pill, Planned, plek, Seg, Sq, Thumb, tint, verf } from './ui.tsx';

const toggle = (t: Task) => { const was = t.status; setTask(t.id, { status: was === KLAAR ? 0 : KLAAR }); if (was !== KLAAR) toast('Klaar', () => setTask(t.id, { status: was })); };
export const Head = ({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) => <header className="ph"><h1>{title}{sub && <span>{sub}</span>}</h1><div className="sp" />{children}</header>;

type RowP = { t: Task; out?: boolean; fresh?: boolean };
const rij = (out?: boolean, fresh?: boolean) => out ? 'rij-uit' : fresh ? 'rij-in' : '';
export const Row = ({ t: was, out, fresh }: RowP) => {
  const d = useData(), t = d.byId.get(was.id) ?? was, late = isLate(t);
  return <div inert={out} className={`tr ${t.status === KLAAR ? 'af' : ''} ${rij(out, fresh)} ${klas(t)}`}>{isAfs(t) ? <AfsMerk t={t} /> : <Box c={kleur(t)[0]} on={t.status === KLAAR} label={`${t.title || 'Naamloos'} klaar`} onClick={() => toggle(t)} />}
    <button className="tn" onClick={() => openItem(t.id)}><span className="el">{t.title || 'Naamloos'}</span><small className="mut"><Sq p={t} />{plek(t, d)}{isAfs(t) && [t.waar && waarKort(t.waar), t.met].filter(Boolean).map(x => `, ${x}`).join('')}{t.repeat && <><I n="rep" s={13} />{herhaalt(t)}</>}</small></button>
    {!isAfs(t) && <Pill k={t.status} />}<Dur t={t} /><span className={`when num ${late ? 'late' : 'mut'}`}>{t.end ? `t/m ${kort(t.end)}` : t.date ? `${kort(t.date)}${t.start != null ? ` ${hm(t.start)}` : ''}` : t.status === KLAAR ? '' : <button className="btn sm" onClick={() => planIn(t)}>Plan in</button>}</span></div>;
};

/** Rijen die netjes in- en uitschuiven. */
const Rows = ({ tasks, empty }: { tasks: Task[]; empty?: React.ReactNode }) => { const items = useLeaving(tasks, t => t.id, 560); return <>{items.length ? items.map(i => <Row key={i.k} t={i.x} out={i.out} fresh={i.fresh} />) : empty}</>; };
const Group = ({ id, head, tasks, cut }: { id: string; head: React.ReactNode; tasks: Task[]; cut: boolean }) => {
  const [shut, fold] = useFold(`groep:${id}`), [more, setMore] = useState(false), show = cut && !more ? tasks.slice(0, 5) : tasks, items = useLeaving(show, t => t.id, 560);
  if (!items.length) return null;
  return <div className="group"><button className="gh" aria-expanded={!shut} onClick={fold}>{head}<I n="down" s={17} /><div className="sp" /><span className="mut num" key={tasks.length}>{tasks.length}</span></button>
    <Fold shut={shut}>{items.map(i => <Row key={i.k} t={i.x} out={i.out} fresh={i.fresh} />)}{show.length < tasks.length && <button className="btn sm" onClick={() => setMore(true)}>Toon alle {tasks.length}</button>}</Fold></div>;
};

const useFor = () => { const d = useData(), { area } = useUi(); return { d, tasks: area === 'alles' || !d.cat.has(area) ? d.tasks : d.tasks.filter(t => t.area === area) }; };

export const Vandaag = () => {
  const { d, tasks } = useFor(), now = useMin(), el = useElapsed(), t0 = today(), s = d.settings, small = useSmall();
  const mine = tasks.filter(t => t.date && t.date <= t0 && (t.end ?? t.date) >= t0), timed = [...mine.filter(t => t.start != null)].sort((a, b) => a.start! - b.start!);
  const virt = tasks.filter(t => t.start != null && occurrences(t, t0, t0).length);
  const loose = mine.filter(t => t.start == null).sort((a, b) => +(a.status === KLAAR) - +(b.status === KLAAR) || a.status - b.status), late = tasks.filter(isLate), open = tasks.filter(t => !t.date && t.status !== KLAAR);
  const busy = [...timed, ...virt].map(t => [t.start!, t.start! + minuten(t)]).sort((a, b) => a[0] - b[0]);
  // Vrije stukken binnen je dag
  const gaps: [number, number][] = []; let m = s.dayStart;
  for (const [a, b] of busy) { if (a > m) gaps.push([m, Math.min(a, s.dayEnd)]); m = Math.max(m, b); }
  if (m < s.dayEnd) gaps.push([m, s.dayEnd]);
  const free = gaps.map(([a, b]) => [Math.max(a, Math.ceil(now / 30) * 30), b] as [number, number]).filter(([a, b]) => b - a >= 30);
  const left = mine.filter(t => !isAfs(t) && t.status !== KLAAR).length, komt = mine.filter(t => isAfs(t) && !geweest(t)).length, last = busy.length ? Math.max(...busy.map(b => b[1])) : 0;
  const sub = !mine.length ? 'Er staat nog niets gepland.' : !left && !komt ? 'Alles is klaar.' : free[0] && free[0][0] < last ? `Om ${hm(free[0][0])} heb je ${duur(free[0][1] - free[0][0])} vrij.` : last > now ? `Vanaf ${hm(last)} ben je vrij.` : !left ? 'Je taken zijn klaar.' : `Nog ${left === 1 ? 'één ding' : `${left} dingen`} af te ronden.`;
  const total = Math.max(1, Math.round((s.dayEnd - s.dayStart) / 30)), cells = timed.flatMap(t => Array(Math.max(1, Math.round(t.dur))).fill(kleur(t)[0]) as string[]), over = cells.length - total;
  const act = el && d.byId.get(el.id), left2 = useLeaving(late, t => t.id);
  const rows = [...timed.map(t => ({ at: t.start!, t, gap: 0 })), ...free.map(([a, b]) => ({ at: a, t: null, gap: b - a }))].sort((a, b) => a.at - b.at);
  return <section className="page"><Head title={cap(dag(t0))} sub={sub}>{small ? <Menu><span className="mut">Laat zien</span><AreaSeg /></Menu> : <button className="btn k" onClick={() => setUi({ quick: 'nieuw' })}><I n="plus" s={16} />Nieuw blokje</button>}</Head>
    <div className="two"><div>
      {act && el && <div className="focus"><div><small>Nu bezig</small><button onClick={() => openItem(act.id)}>{act.title || 'Naamloos'}</button></div><b className="num">{klok(act.spent + el.sec)}</b><button className="ib" aria-label="Pauze" onClick={stopFocus}><I n="pause" /></button></div>}
      {left2.length > 0 && <div className="card"><div className="row"><h2>Bleef liggen</h2><div className="sp" />{late.length > 1 && <button className="btn sm" onClick={() => late.forEach(t => setTask(t.id, { date: t0, start: null, end: null }))}>Alles vandaag</button>}</div>
        {left2.map(({ k, x: t, out, fresh }) => <div className={`late ${rij(out, fresh)}`} inert={out} key={k}><Sq p={t} /><button className="tn el" onClick={() => openItem(t.id)}>{t.title || 'Naamloos'}</button><span className="mut">{kort(t.end ?? t.date!)}</span><div className="row"><button className="btn sm k" onClick={() => setTask(t.id, { date: t0, start: null, end: null })}>Vandaag</button><button className="btn sm" onClick={() => setTask(t.id, { date: null, start: null, end: null, repeat: t.repeat })}>Later</button><button className="btn sm" onClick={() => del(t.id)}>Weg</button></div></div>)}</div>}
      <h2>Op tijd</h2>
      {rows.length ? <div className="tl">{rows.map(r => <div key={r.t?.id ?? `g${r.at}`}><span className="mut num">{hm(r.at)}</span>{r.t ? <div className={`tb ${klas(r.t)} ${r.t.status === KLAAR ? 'klaar' : ''}`} style={tint(r.t)}><button onClick={() => openItem(r.t!.id)}><b>{r.t.title || 'Naamloos'}</b><span>{[plek(r.t, d), ...(isAfs(r.t) ? [r.t.waar && waarKort(r.t.waar), r.t.met] : [])].filter(Boolean).join(', ')}</span></button><Dur t={r.t} />{isAfs(r.t) ? <I n="afs" s={18} /> : <>{r.t.status !== KLAAR && el?.id !== r.t.id && <button className="ib" aria-label={`Start ${r.t.title}`} onClick={() => startFocus(r.t!.id)}><I n="play" s={16} /></button>}<Box c={kleur(r.t)[0]} on={r.t.status === KLAAR} label={`${r.t.title} klaar`} onClick={() => toggle(r.t!)} /></>}</div>
        : <button className="gap" onClick={() => openItem(addTask({ date: t0, start: r.at, dur: Math.min(2, r.gap / 30 | 0), area: standaard() }).id)}>{duur(r.gap)} vrij<I n="plus" s={16} /></button>}</div>)}</div> : <Empty title="Geen blokjes met een tijd" />}
    </div><div>
      {loose.length > 0 && <h2>Vandaag, zonder tijd</h2>}<Rows tasks={loose} />
      <h2>Nog inplannen</h2><Rows tasks={open.slice(0, 6)} empty={<Planned />} />{open.length > 6 && <button className="btn" onClick={() => go('taken')}>Alle {open.length} bekijken</button>}
      <div className="card"><div className="row"><h2>{over > 0 ? `${over} blokjes te veel` : `${cells.length} van ${total} blokjes`}</h2></div><div className="teller" aria-hidden>{Array.from({ length: Math.max(total, cells.length) }, (_, i) => <i key={i} className={i >= total ? 'over' : ''} style={{ background: cells[i], '--i': i } as React.CSSProperties} />)}</div>{over > 0 && <p className="mut">Je hebt {duur(over * 30)} meer gepland dan er in je dag past.</p>}</div>
      <RoutinesVandaag />
    </div></div></section>;
};


type Groep = 'status' | 'datum' | 'project' | 'cat';
export const Taken = () => {
  const { d, tasks } = useFor(), { project, cat } = useUi(), [by, setBy] = useState<Groep>('status'), small = useSmall(), [cols, setCols] = useState(() => { try { return localStorage.getItem('taken') === 'kolommen'; } catch { return false; } });
  const kies = (v: boolean) => { setCols(v); try { localStorage.setItem('taken', v ? 'kolommen' : 'rijen'); } catch { /* privémodus */ } };
  const p = project ? d.pr.get(project) : undefined, c = !p && cat ? d.cat.get(cat) : undefined, alle = p ? d.tasks.filter(t => t.project === p.id) : c ? d.tasks.filter(t => t.area === c.id) : tasks, mine = alle.filter(t => !isAfs(t)), afspraken = alle.filter(isAfs), [wat, setWat] = useState<'taken' | 'afspraken'>('taken'), t0 = today();
  const lb = labels(d.settings).map(x => x.k);
  const key = (t: Task) => by === 'status' ? stap(t.status, d.settings) : by === 'project' ? t.project ?? '' : by === 'cat' ? t.area : t.status === KLAAR ? 5 : !t.date ? 4 : isLate(t) ? 0 : t.date <= t0 ? 1 : t.date <= addDays(monday(t0), 6) ? 2 : 3;
  const groups: [string | number, React.ReactNode][] = by === 'status' ? [...lb.slice(1, -1), 0, KLAAR].map(k => [k, <Pill k={k} />]) : by === 'project' ? [...d.projects.map(x => [x.id, <h2><Sq p={x.id} />{x.name || 'Naamloos project'}</h2>] as [string, React.ReactNode]), ['', <h2>Geen project</h2>]] : by === 'cat' ? d.cats.map(c => [c.id, <h2><Sq p={{ project: null, area: c.id }} />{c.name}</h2>] as [string, React.ReactNode]) : ['Bleef liggen', 'Vandaag', 'Deze week', 'Later', 'Nog inplannen', label(KLAAR)].map((x, i) => [i, <h2>{x}</h2>]);
  const sort = (a: Task, b: Task) => a.status === KLAAR && b.status === KLAAR ? (b.doneAt ?? 0) - (a.doneAt ?? 0) : (a.date ?? 'z') < (b.date ?? 'z') ? -1 : a.date === b.date ? (a.start ?? -1) - (b.start ?? -1) : 1;
  const opties: [Groep, string][] = [['status', 'Status'], ['datum', 'Datum'], ...(p ? [] : [['project', 'Project']] as [Groep, string][]), ...(p || c ? [] : [['cat', 'Categorie']] as [Groep, string][])];
  const area = p?.area ?? standaard(), toon = c?.id ?? getUi().area, t1 = { project: p?.id ?? null, area };
  const kolommen = (): Kolom[] => (by === 'status' ? lb.map(k => ({ k, name: label(k), patch: () => ({ status: k }), nieuw: k === KLAAR ? null : { ...t1, status: k } }))
    : by === 'project' ? [...d.projects.filter(x => !d.cat.has(toon) || x.area === toon).map(x => ({ k: x.id, name: x.name || 'Naamloos project', patch: () => ({ project: x.id }), nieuw: { project: x.id } })), { k: '', name: 'Geen project', patch: () => ({ project: null }), nieuw: t1 }]
    : by === 'cat' ? d.cats.filter(x => !d.cat.has(toon) || x.id === toon).map(c => ({ k: c.id, name: c.name, patch: () => ({ area: c.id, project: null }), nieuw: { project: null, area: c.id } }))
    : ['Bleef liggen', 'Vandaag', 'Deze week', 'Later', 'Nog inplannen', label(KLAAR)].map((name, k) => ({ k, name, patch: k === 1 ? naarVandaag : k === 4 ? (t: Task) => ({ date: null, start: null, end: null, repeat: null, ...(t.status === KLAAR ? { status: 0 } : {}) }) : k === 5 ? () => ({ status: KLAAR }) : null, nieuw: k === 1 ? { ...t1, date: t0 } : k === 4 ? t1 : null })))
    .map(x => ({ ...x, id: `${by}:${x.k}`, head: groups.find(g => g[0] === x.k)![1], tasks: mine.filter(t => key(t) === x.k).sort(sort) } as Kolom)).filter(x => by !== 'datum' || x.tasks.length || x.patch);
  const afs = wat === 'afspraken', wanneer = (t: Task) => t.status === KLAAR || geweest(t) ? 4 : !t.date ? 3 : t.date <= t0 ? 0 : t.date <= addDays(monday(t0), 6) ? 1 : 2;
  const nieuwAfs = () => openItem(addTask({ ...t1, soort: 'afspraak', date: t0 }).id);
  return <section className={`page taken ${cols && !afs ? 'breed' : ''}`}>{p ? <header className="ph"><h1><button className="pnaam" title="Project aanpassen" onClick={() => editProject(p)}><Sq p={p.id} />{p.name || 'Naamloos project'}<I n="pen" s={18} /></button><span>{mine.filter(t => t.status !== KLAAR).length} open</span></h1></header>
    : c ? <header className="ph"><h1><button className="pnaam" title="Categorie aanpassen" onClick={() => editCat(c)}><Sq p={{ project: null, area: c.id }} />{c.name}<I n="pen" s={18} /></button><span>{mine.filter(t => t.status !== KLAAR).length} open</span></h1></header>
    : <Head title="Taken" sub={`${mine.filter(t => t.status !== KLAAR).length} open`}>{small && <Menu><span className="mut">Laat zien</span><AreaSeg /></Menu>}</Head>}
    <div className="row tools"><Seg<'taken' | 'afspraken'> label="Laat zien" value={wat} options={[['taken', 'Taken'], ['afspraken', `Afspraken${afspraken.length ? ` ${afspraken.filter(t => wanneer(t) < 4).length}` : ''}`]]} onChange={setWat} />{afs ? <><div className="sp" /><button className="btn k" onClick={nieuwAfs}><I n="plus" s={16} />Nieuwe afspraak</button></> : <>{small ? <Lijst<Groep> label="Groeperen" cls="filter" value={by} options={opties} onChange={setBy} text={<><span className="mut">Per</span> {opties.find(o => o[0] === by)![1].toLowerCase()}</>} /> : <Seg<Groep> label="Groeperen" value={by} options={opties} onChange={setBy} />}{small && <div className="sp" />}<div className="seg ind" role="group" aria-label="Indeling">{([[false, 'rijen', 'Onder elkaar'], [true, 'kolommen', 'Naast elkaar']] as const).map(([v, i, l]) => <button key={i} aria-label={l} title={l} aria-pressed={cols === v} className={cols === v ? 'on' : ''} onClick={() => kies(v)}><I n={i} s={17} /></button>)}<Thumb /></div>{!small && <><div className="sp" /><button className="btn k" onClick={() => setUi({ quick: 'nieuw' })}><I n="plus" s={16} />Nieuw blokje</button></>}</>}</div>
    {afs ? !afspraken.length ? <Empty title="Nog geen afspraken" /> : ['Vandaag', 'Deze week', 'Later', 'Nog geen datum', 'Geweest'].map((naam, k) => <Group key={naam} id={`afs:${k}`} head={<h2>{naam}</h2>} tasks={afspraken.filter(t => wanneer(t) === k).sort((a, b) => k === 4 ? -sort({ ...a, status: 0 }, { ...b, status: 0 }) : sort(a, b))} cut={k === 4} />) : <>{!cols && !mine.length && <Empty title={c ? `Nog geen taken in ${c.name}` : 'Nog geen taken'} />}
    {cols ? <Bord key={by} kolommen={kolommen()} toggle={toggle} /> : groups.map(([k, h]) => { const all = mine.filter(t => key(t) === k).sort(sort), klaar = k === (by === 'status' ? KLAAR : by === 'datum' ? 5 : -1), id = `${by}:${k}`; return <Group key={id} id={id} head={h} tasks={all} cut={klaar} />; })}</>}</section>;
};

export const Notities = () => {
  const d = useData(), withNote = d.tasks.filter(t => t.note.trim()).sort((a, b) => b.created - a.created);
  const card = (x: { id: string; title: string; note: string; project: string | null }, extra?: string) => <button className="nc" key={x.id} onClick={() => openItem(x.id)}><b>{x.title || 'Naamloos'}</b><p>{x.note || 'Leeg'}</p><small className="mut"><Sq p={x} />{d.pr.get(x.project ?? '')?.name ?? 'Geen project'}{extra && `, ${extra}`}</small></button>;
  const add = () => { const n: Note = { id: uid(), title: '', project: null, note: '', checks: [], created: Date.now() }; save('note', n); openItem(n.id); };
  return <section className="page"><Head title="Notities"><button className="btn k" onClick={add}><I n="plus" s={16} />Nieuwe notitie</button></Head>
    {d.notes.length ? <div className="notes">{d.notes.map(n => card(n))}</div> : <Empty title="Nog geen losse notities" />}
    {withNote.length > 0 && <><h2>Bij je blokjes</h2><div className="notes">{withNote.map(t => card(t, t.date ? kort(t.date) : undefined))}</div></>}</section>;
};

export const Terugblik = () => {
  const d = useData(), [mon, setMon] = useState(monday(today())), end = addDays(mon, 6), now = nowMin(), t0 = today();
  const done = d.tasks.filter(t => t.status === KLAAR && (() => { const x = t.date ? t.end ?? t.date : null; return x ? x >= mon && x <= end : t.doneAt != null && t.doneAt >= dt(mon).setHours(0) && t.doneAt < dt(addDays(mon, 7)).setHours(0); })());
  const min = (t: Task) => t.spent > 60 ? t.spent / 60 : minuten(t), sum = (l: Task[]) => l.reduce((a, t) => a + min(t), 0);
  const all = sum(done), cats = d.cats.map(c => ({ c, m: sum(done.filter(t => t.area === c.id)) })).filter(x => x.m);
  const per = [...new Set(done.map(t => t.project ?? `:${t.area}`))].map(k => { const l = done.filter(t => (t.project ?? `:${t.area}`) === k); return { id: k, t: l[0], m: sum(l) }; }).sort((a, b) => b.m - a.m), max = per[0]?.m ?? 1;
  const missed = d.tasks.filter(t => !isAfs(t) && t.date && t.status !== KLAAR && t.date >= mon && (t.end ?? t.date) <= end && ((t.end ?? t.date) < t0 || (t.date === t0 && t.start != null && t.start + minuten(t) < now)));
  const vast = d.habits.map(h => ({ h, n: telling(h, mon, end < t0 ? end : t0) })).filter(x => x.n.totaal);
  const nA = done.filter(isAfs).length, nT = done.length - nA;
  const track = done.filter(t => t.spent > 60);
  return <section className="page"><Head title={`Week ${weekNo(mon)}`} sub={`${mon.slice(5, 7) === end.slice(5, 7) ? dt(mon).getDate() : dag(mon).split(' ').slice(1).join(' ')} tot en met ${dag(end).split(' ').slice(1).join(' ')}`}><div className="row nav-date"><button className="btn ic" aria-label="Vorige week" onClick={() => setMon(addDays(mon, -7))}><I n="l" s={16} /></button><button className="btn ic" aria-label="Volgende week" disabled={diff(mon, t0) < 7} onClick={() => setMon(addDays(mon, 7))}><I n="r" s={16} /></button></div></Head>
    {!done.length ? <Empty title="Nog niets afgerond deze week" /> : <>
      <div className="wp">{cats.map(({ c, m }) => <div key={c.id} style={{ flex: m }}><i style={{ background: kleur({ project: null, area: c.id })[0] }} />{c.name} <b className="num">{duur(m)}</b></div>)}</div>
      <p className="mut">{[nT && `${nT} ${nT === 1 ? 'taak' : 'taken'} klaar`, nA && `${nA} ${nA === 1 ? 'afspraak' : 'afspraken'} gehad`].filter(Boolean).join(' en ')}, samen {duur(all)}. {track.length ? `Bij ${track.length} telt de echte tijd van de timer, bij de rest de geplande duur.` : ''}</p>
      <h2>Per project</h2><div className="pb">{per.map((x, i) => <div key={x.id}><span className="el"><Sq p={x.t} /><span className="el">{x.t.project ? plek(x.t, d) : `${plek(x.t, d)}, los`}</span></span><div><i style={{ width: `${x.m / max * 100}%`, background: kleur(x.t)[0], '--i': i } as React.CSSProperties} /></div><b className="num">{duur(x.m)}</b></div>)}</div></>}
    {vast.length > 0 && <><h2>Routines</h2><div className="pb">{vast.map(({ h, n }, i) => <div key={h.id}><span><Sq p={{ project: null, area: h.area ?? undefined }} /><span className="el">{h.name}</span></span><div><i style={{ width: `${n.gedaan / n.totaal * 100}%`, minWidth: n.gedaan ? undefined : 0, background: kleur({ project: null, area: h.area ?? undefined })[0], '--i': i } as React.CSSProperties} /></div><b className="num">{n.gedaan} van {n.totaal}</b></div>)}</div></>}
    {missed.length > 0 && <><h2>Niet afgekomen</h2><Rows tasks={missed} /></>}</section>;
};

type Bip = Event & { prompt: () => Promise<void> };
let bip: Bip | null = null; const bipSubs = new Set<() => void>();
addEventListener('beforeinstallprompt', e => { e.preventDefault(); bip = e as Bip; bipSubs.forEach(f => f()); });
const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
const ios = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

type Thema = 'auto' | 'licht' | 'donker';
const readThema = (): Thema => { try { return (localStorage.getItem('thema') as Thema | null) ?? 'auto'; } catch { return 'auto'; } };
const Labels = () => {
  const { settings: s, tasks } = useData(), lijst = labels(s), [nieuw, setNieuw] = useState('');
  const bezet = (naam: string, k = -1) => lijst.some(x => x.k !== k && label(x.k).toLowerCase() === naam.toLowerCase()) && (toast('Dit label bestaat al'), true);
  const hernoem = (k: number, el: HTMLInputElement) => { const naam = el.value.trim() || STATUS[k] || label(k); if (naam === label(k) || bezet(naam, k)) el.value = label(k); else naamLabel(k, naam); };
  const wis = async (k: number) => {
    const n = tasks.filter(t => t.status === k).length;
    if (!n || await vraag({ title: `Label ${label(k)} verwijderen?`, text: `${n === 1 ? 'Eén taak gaat' : `${n} taken gaan`} terug naar ${label(0)}.`, yes: 'Verwijder', red: true })) wisLabel(k);
  };
  return <div className="card"><h2>Labels</h2><p className="mut">De stappen van je taken. {label(0)} en {label(KLAAR)} blijven altijd bestaan, hernoemen kan wel.</p>
    <div className="labels">{lijst.map(({ k }) => <div className="row" key={k}><span className={`pill ${verf(k)}`} aria-hidden><Pie k={k} /></span><input key={label(k)} defaultValue={label(k)} maxLength={20} aria-label={`Naam van label ${label(k)}`} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={e => hernoem(k, e.currentTarget)} />{k !== 0 && k !== KLAAR ? <button className="ib" aria-label={`Label ${label(k)} verwijderen`} title="Verwijderen" onClick={() => void wis(k)}><I n="bin" s={17} /></button> : <span className="ib" aria-hidden />}</div>)}</div>
    <form className="row addf" onSubmit={e => { e.preventDefault(); const naam = nieuw.trim(); if (naam && !bezet(naam)) { nieuwLabel(naam); setNieuw(''); } }}><input value={nieuw} maxLength={20} placeholder="Nieuw label" aria-label="Nieuw label" onChange={e => setNieuw(e.target.value)} /><button className="btn" disabled={!nieuw.trim()}>Voeg toe</button></form></div>;
};

export const Instellingen = () => {
  const [thema, show] = useState(readThema);
  const setThema = (v: Thema) => {
    show(v); try { localStorage.setItem('thema', v); } catch { /* privémodus */ }
    const go = () => { dispatchEvent(new Event('thema')); };
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(go); else go();
  };
  const d = useData(), s = useSync(), [, re] = useState(0), [busy, setBusy] = useState(false), file = useRef<HTMLInputElement>(null);
  useEffect(() => { const f = () => re(x => x + 1); bipSubs.add(f); const i = setInterval(f, 5000); return () => { bipSubs.delete(f); clearInterval(i); }; }, []);
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); } catch (e) { toast(e instanceof Error && !(e instanceof TypeError) ? e.message : 'Geen verbinding. Probeer het zo nog eens.'); } finally { setBusy(false); } };
  return <section className="page"><Head title="Instellingen" /><div className="inst"><div><div>
    <AccountCard ask={() => dispatchEvent(new Event('welkom'))} />
    <Labels /></div><div>
    <div className="card"><h2>Uiterlijk</h2><Seg<Thema> label="Uiterlijk" value={thema} options={[['auto', 'Automatisch'], ['licht', 'Licht'], ['donker', 'Donker']]} onChange={setThema} /></div>
    <div className="card"><h2>Herinneringen</h2><div className="row"><Lijst<number> label="Wanneer je een herinnering krijgt" value={d.settings.remind ?? VOORAF} options={[[0, 'Op tijd'], [5, '5 min ervoor'], [10, '10 min ervoor'], [15, '15 min ervoor'], [30, '30 min ervoor'], [60, '1 uur ervoor'], [120, '2 uur ervoor'], [1440, '1 dag ervoor']]} onChange={setRemind} /></div><p className="mut" style={{ marginTop: 8 }}>Geldt voor elke taak en afspraak met een tijd.</p>{!canNotify() ? <p className="mut">{ios && !standalone ? 'Op je iPhone werken meldingen pas als Blokje op je beginscherm staat.' : 'Deze browser ondersteunt geen meldingen.'}</p> : s.push ? <><p>Staan aan. {localStorage.getItem('meldingen') === '2' ? 'Je krijgt ze ook als Blokje dicht is.' : `Je krijgt ze zolang Blokje open is. ${s.token ? 'Blokje probeert ze ook te laten werken als het dicht is.' : 'Met een account krijg je ze altijd.'}`}</p><button className="btn" onClick={() => run(disablePush)}>Zet uit</button></> : <><button className="btn k" disabled={busy} onClick={() => run(async () => { toast(await enablePush() === 'push' ? 'Herinneringen staan aan' : 'Aan, zolang Blokje open is'); })}>Zet aan</button></>}</div>
    {!standalone && <div className="card"><h2>Installeer Blokje</h2>{bip ? <button className="btn k" onClick={async () => { await bip!.prompt(); bip = null; re(x => x + 1); }}>Installeer</button> : <p className="mut">{ios ? 'Open Blokje in Safari, tik op Deel en kies Zet op beginscherm. Log daarna in de geïnstalleerde app in.' : 'Kies in het menu van Chrome of Edge voor Installeren. Op Android heet het ook wel Toevoegen aan startscherm.'}</p>}</div>}
    <div className="card"><h2>Je dag</h2><div className="row"><Tijd label="Begin van je dag" valid={v => v < d.settings.dayEnd} hint={`Kies een tijd voor ${hm(d.settings.dayEnd)}.`} value={d.settings.dayStart} onChange={v => save('settings', { ...d.settings, dayStart: v })} /><span className="mut">tot</span><Tijd label="Einde van je dag" valid={v => v > d.settings.dayStart} hint={`Kies een tijd na ${hm(d.settings.dayStart)}.`} value={d.settings.dayEnd} onChange={v => save('settings', { ...d.settings, dayEnd: v })} /></div></div>
    <div className="card"><h2>Back-up</h2><div className="row"><button className="btn" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportAll()], { type: 'application/json' })); a.download = `blokje-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }}>Download</button><button className="btn" onClick={() => file.current?.click()}>Zet terug</button><input ref={file} type="file" accept=".json,application/json" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) try { toast(`${importAll(await f.text())} onderdelen teruggezet`); } catch { toast('Dit is geen back-up van Blokje'); } }} /></div></div></div></div></div><p className="bron"><a href="https://www.flaticon.com/uicons" target="_blank" rel="noopener noreferrer">Uicons by Flaticon</a></p></section>;
};

export const Meer = () => { const d = useData(); return <><div className="row"><Logo s={30} /><b>Blokje</b></div><div className="mm">{([['notities', 'note', 'Notities'], ['gewoontes', 'flame', 'Routines'], ['terugblik', 'chart', 'Terugblik'], ['instellingen', 'gear', 'Instellingen']] as const).map(([v, i, l]) => <button key={v} className="nv" onClick={() => go(v)}><I n={i} />{l}</button>)}</div>{d.cats.map(c => <CatGroep key={c.id} c={c} sheet />)}<button className="nv" onClick={newCat}><I n="plus" />Nieuwe categorie</button></>; };
