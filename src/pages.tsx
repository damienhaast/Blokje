import { useEffect, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import { addDays, cap, dag, diff, DK, dow, dt, duur, hm, kort, monday, nowMin, parseHm, range, today, weekNo } from './dates.ts';
import { type Area, isLate, KLAAR, KLEUR, occurrences, type Habit, type Note, type Project, type Task, uid } from './model.ts';
import { addTask, del, delProject, exportAll, getUi, go, importAll, openItem, save, setTask, setUi, startFocus, stopFocus, toast, useData, useUi } from './store.ts';
import { canNotify, createSpace, disablePush, enablePush, join, leave, pairCode, syncNow, useSync } from './sync.ts';
import { klok, planIn, useElapsed } from './Detail.tsx';
import { repeatText } from './Quick.tsx';
import { useMin, useSmall } from './Agenda.tsx';
import { Fold, useFold, useLeaving } from './motion.tsx';
import { Box, Dur, Empty, I, kleur, Logo, Menu, AreaSeg, Pill, Planned, Seg, Sq, tint } from './ui.tsx';

const toggle = (t: Task) => { const was = t.status; setTask(t.id, { status: was === KLAAR ? 0 : KLAAR }); if (was !== KLAAR) toast('Klaar', () => setTask(t.id, { status: was })); };
const Head = ({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) => <header className="ph"><h1>{title}{sub && <span>{sub}</span>}</h1><div className="sp" />{children}</header>;

type RowP = { t: Task; out?: boolean; fresh?: boolean };
const rij = (out?: boolean, fresh?: boolean) => out ? 'rij-uit' : fresh ? 'rij-in' : '';
export const Row = ({ t: was, out, fresh }: RowP) => {
  const d = useData(), t = d.byId.get(was.id) ?? was, late = isLate(t) || (t.deadline && t.deadline < today() && t.status !== KLAAR);
  return <div inert={out} className={`tr ${t.status === KLAAR ? 'af' : ''} ${rij(out, fresh)}`}><Box c={kleur(t.project)[0]} on={t.status === KLAAR} label={`${t.title || 'Naamloos'} klaar`} onClick={() => toggle(t)} />
    <button className="tn" onClick={() => openItem(t.id)}><span className="el">{t.title || 'Naamloos'}</span><small className="mut"><Sq p={t.project} />{d.pr.get(t.project ?? '')?.name ?? (t.area === 'werk' ? 'Werk' : 'Privé')}{t.repeat && <><I n="rep" s={13} />{repeatText(t.repeat)}</>}{t.deadline && <> deadline {kort(t.deadline)}</>}</small></button>
    <Pill k={t.status} /><Dur t={t} /><span className={`when num ${late ? 'late' : 'mut'}`}>{t.end ? `t/m ${kort(t.end)}` : t.date ? `${kort(t.date)}${t.start != null ? ` ${hm(t.start)}` : ''}` : t.status === KLAAR ? '' : <button className="btn sm" onClick={() => planIn(t)}>Plan in</button>}</span></div>;
};

/** Rijen die netjes in- en uitschuiven. */
const Rows = ({ tasks, empty }: { tasks: Task[]; empty?: React.ReactNode }) => { const items = useLeaving(tasks, t => t.id, 560); return <>{items.length ? items.map(i => <Row key={i.k} t={i.x} out={i.out} fresh={i.fresh} />) : empty}</>; };
const Group = ({ id, head, tasks, cut }: { id: string; head: React.ReactNode; tasks: Task[]; cut: boolean }) => {
  const [shut, fold] = useFold(`groep:${id}`), [more, setMore] = useState(false), show = cut && !more ? tasks.slice(0, 5) : tasks, items = useLeaving(show, t => t.id, 560);
  if (!items.length) return null;
  return <div className="group"><button className="gh" aria-expanded={!shut} onClick={fold}>{head}<I n="down" s={17} /><div className="sp" /><span className="mut num" key={tasks.length}>{tasks.length}</span></button>
    <Fold shut={shut}>{items.map(i => <Row key={i.k} t={i.x} out={i.out} fresh={i.fresh} />)}{show.length < tasks.length && <button className="btn sm" onClick={() => setMore(true)}>Toon alle {tasks.length}</button>}</Fold></div>;
};

const useFor = () => { const d = useData(), { area } = useUi(); return { d, tasks: area === 'alles' ? d.tasks : d.tasks.filter(t => t.area === area) }; };

export const Vandaag = () => {
  const { d, tasks } = useFor(), now = useMin(), el = useElapsed(), t0 = today(), s = d.settings, small = useSmall();
  const mine = tasks.filter(t => t.date && t.date <= t0 && (t.end ?? t.date) >= t0), timed = [...mine.filter(t => t.start != null)].sort((a, b) => a.start! - b.start!);
  const virt = tasks.filter(t => t.start != null && occurrences(t, t0, t0).length);
  const loose = mine.filter(t => t.start == null).sort((a, b) => a.status - b.status), late = tasks.filter(isLate), open = tasks.filter(t => !t.date && t.status !== KLAAR);
  const busy = [...timed, ...virt].map(t => [t.start!, t.start! + t.dur * 30]).sort((a, b) => a[0] - b[0]);
  // Vrije stukken binnen je dag
  const gaps: [number, number][] = []; let m = s.dayStart;
  for (const [a, b] of busy) { if (a > m) gaps.push([m, Math.min(a, s.dayEnd)]); m = Math.max(m, b); }
  if (m < s.dayEnd) gaps.push([m, s.dayEnd]);
  const free = gaps.map(([a, b]) => [Math.max(a, Math.ceil(now / 30) * 30), b] as [number, number]).filter(([a, b]) => b - a >= 30);
  const left = mine.filter(t => t.status !== KLAAR).length, last = busy.length ? Math.max(...busy.map(b => b[1])) : 0;
  const sub = !mine.length ? 'Er staat nog niets gepland.' : !left ? 'Alles is klaar.' : free[0] && free[0][0] < last ? `Om ${hm(free[0][0])} heb je ${duur(free[0][1] - free[0][0])} vrij.` : last > now ? `Vanaf ${hm(last)} ben je vrij.` : `Nog ${left === 1 ? 'één ding' : `${left} dingen`} af te ronden.`;
  const total = Math.max(1, Math.round((s.dayEnd - s.dayStart) / 30)), cells = timed.flatMap(t => Array(t.dur).fill(kleur(t.project)[0]) as string[]), over = cells.length - total;
  const act = el && d.byId.get(el.id), left2 = useLeaving(late, t => t.id);
  const rows = [...timed.map(t => ({ at: t.start!, t, gap: 0 })), ...free.map(([a, b]) => ({ at: a, t: null, gap: b - a }))].sort((a, b) => a.at - b.at);
  return <section className="page"><Head title={cap(dag(t0))} sub={sub}>{small ? <Menu><span className="mut">Laat zien</span><AreaSeg /></Menu> : <button className="btn k" onClick={() => setUi({ quick: 'nieuw' })}><I n="plus" s={16} />Nieuw blokje</button>}</Head>
    <div className="two"><div>
      {act && el && <div className="focus"><div><small>Nu bezig</small><button onClick={() => openItem(act.id)}>{act.title || 'Naamloos'}</button></div><b className="num">{klok(act.spent + el.sec)}</b><button className="ib" aria-label="Pauze" onClick={stopFocus}><I n="pause" /></button></div>}
      {left2.length > 0 && <div className="card"><div className="row"><h2>Bleef liggen</h2><div className="sp" />{late.length > 1 && <button className="btn sm" onClick={() => late.forEach(t => setTask(t.id, { date: t0, start: null, end: null }))}>Alles vandaag</button>}</div>
        {left2.map(({ k, x: t, out, fresh }) => <div className={`late ${rij(out, fresh)}`} inert={out} key={k}><Sq p={t.project} /><button className="tn el" onClick={() => openItem(t.id)}>{t.title || 'Naamloos'}</button><span className="mut">{kort(t.end ?? t.date!)}</span><div className="row"><button className="btn sm k" onClick={() => setTask(t.id, { date: t0, start: null, end: null })}>Vandaag</button><button className="btn sm" onClick={() => setTask(t.id, { date: null, start: null, end: null, repeat: t.repeat })}>Later</button><button className="btn sm" onClick={() => del(t.id)}>Weg</button></div></div>)}</div>}
      <h2>Op tijd</h2>
      {rows.length ? <div className="tl">{rows.map(r => <div key={r.t?.id ?? `g${r.at}`}><span className="mut num">{hm(r.at)}</span>{r.t ? <div className={`tb ${r.t.status === KLAAR ? 'klaar' : ''}`} style={tint(r.t.project)}><button onClick={() => openItem(r.t!.id)}><b>{r.t.title || 'Naamloos'}</b><span>{d.pr.get(r.t.project ?? '')?.name ?? 'Geen project'}</span></button><Dur t={r.t} />{r.t.status !== KLAAR && el?.id !== r.t.id && <button className="ib" aria-label={`Start ${r.t.title}`} onClick={() => startFocus(r.t!.id)}><I n="play" s={16} /></button>}<Box c={kleur(r.t.project)[0]} on={r.t.status === KLAAR} label={`${r.t.title} klaar`} onClick={() => toggle(r.t!)} /></div>
        : <button className="gap" onClick={() => openItem(addTask({ date: t0, start: r.at, dur: Math.min(2, r.gap / 30 | 0), area: getUi().area === 'werk' ? 'werk' : 'prive' }).id)}>{duur(r.gap)} vrij<I n="plus" s={16} /></button>}</div>)}</div> : <Empty title="Geen blokjes met een tijd">Je dag is voorbij of nog leeg.</Empty>}
    </div><div>
      {loose.length > 0 && <h2>Vandaag, zonder tijd</h2>}<Rows tasks={loose} />
      <h2>Nog inplannen</h2><Rows tasks={open.slice(0, 6)} empty={<Planned />} />{open.length > 6 && <button className="btn" onClick={() => go('taken')}>Alle {open.length} bekijken</button>}
      <div className="card"><div className="row"><h2>{over > 0 ? `${over} blokjes te veel` : `${cells.length} van ${total} blokjes`}</h2></div><div className="teller" aria-hidden>{Array.from({ length: Math.max(total, cells.length) }, (_, i) => <i key={i} className={i >= total ? 'over' : ''} style={{ background: cells[i], '--i': i } as React.CSSProperties} />)}</div><p className="mut">{over > 0 ? `Je hebt ${duur(over * 30)} meer gepland dan er in je dag past.` : 'Eén blokje is een half uur.'}</p></div>
      {d.habits.length > 0 && <div className="card"><h2>Gewoontes</h2>{d.habits.map(h => <div className="hab" key={h.id}><Box on={!!h.days[t0]} label={h.name} onClick={() => flip(h, t0)} /><span>{h.name}</span></div>)}</div>}
    </div></div></section>;
};

const Kleuren = ({ p }: { p: Project }) => <div className="kl" role="group" aria-label="Kleur">{KLEUR.map((k, i) => <button key={k[0]} aria-label={['Groenblauw', 'Roze', 'Oker', 'Blauw', 'Paars', 'Rood', 'Groen', 'Grijs'][i]} aria-pressed={p.color === i} style={{ background: k[0] }} className={p.color === i ? 'on' : ''} onClick={() => save('project', { ...p, color: i } as Project)} />)}</div>;
export const newProject = (area: Area, order: number) => { const p: Project = { id: uid(), name: '', color: order % 7, area, order }; save('project', p); go('taken', p.id); };

export const Taken = () => {
  const { d, tasks } = useFor(), { project } = useUi(), [by, setBy] = useState<'status' | 'datum' | 'project'>('status'), small = useSmall();
  const p = project ? d.pr.get(project) : undefined, mine = p ? d.tasks.filter(t => t.project === p.id) : tasks, t0 = today();
  const key = (t: Task) => by === 'status' ? t.status : by === 'project' ? t.project ?? '' : t.status === KLAAR ? 5 : !t.date ? 4 : isLate(t) ? 0 : t.date <= t0 ? 1 : t.date <= addDays(monday(t0), 6) ? 2 : 3;
  const groups: [string | number, React.ReactNode][] = by === 'status' ? [1, 2, 3, 0, 4].map(k => [k, <Pill k={k} />]) : by === 'project' ? [...d.projects.map(x => [x.id, <h2><Sq p={x.id} />{x.name || 'Naamloos project'}</h2>] as [string, React.ReactNode]), ['', <h2>Geen project</h2>]] : ['Bleef liggen', 'Vandaag', 'Deze week', 'Later', 'Nog inplannen', 'Klaar'].map((x, i) => [i, <h2>{x}</h2>]);
  const sort = (a: Task, b: Task) => a.status === KLAAR && b.status === KLAAR ? (b.doneAt ?? 0) - (a.doneAt ?? 0) : (a.date ?? 'z') < (b.date ?? 'z') ? -1 : a.date === b.date ? (a.start ?? -1) - (b.start ?? -1) : 1;
  return <section className="page">{p ? <header className="ph"><div className="pn"><input className="titel" autoFocus={!p.name} value={p.name} placeholder="Naam van je project" aria-label="Projectnaam" onChange={e => save('project', { ...p, name: e.target.value } as Project)} /><div className="row"><Kleuren p={p} /><Seg<Area> label="Soort" value={p.area} options={[['werk', 'Werk'], ['prive', 'Privé']]} onChange={area => { save('project', { ...p, area } as Project); d.tasks.filter(t => t.project === p.id).forEach(t => setTask(t.id, { area })); }} /><button className="btn" onClick={() => { go('taken'); delProject(p.id); }}><I n="bin" s={16} />Verwijder project</button></div></div></header>
    : <Head title="Taken" sub={`${mine.filter(t => t.status !== KLAAR).length} open`}>{small && <Menu><span className="mut">Laat zien</span><AreaSeg /></Menu>}</Head>}
    <div className="row tools"><Seg label="Groeperen" value={by} options={[['status', 'Status'], ['datum', 'Datum'], ...(p ? [] : [['project', 'Project']] as ['project', string][])]} onChange={setBy} /><div className="sp" /><button className="btn k" onClick={() => setUi({ quick: 'nieuw' })}><I n="plus" s={16} />Nieuw blokje</button></div>
    {!mine.length && <Empty title="Nog geen taken">Typ iets als “vrijdag 10 uur bellen” en het staat meteen goed.</Empty>}
    {groups.map(([k, h]) => { const all = mine.filter(t => key(t) === k).sort(sort), klaar = k === (by === 'status' ? KLAAR : by === 'datum' ? 5 : -1), id = `${by}:${k}`; return <Group key={id} id={id} head={h} tasks={all} cut={klaar} />; })}</section>;
};

export const Notities = () => {
  const d = useData(), withNote = d.tasks.filter(t => t.note.trim()).sort((a, b) => b.created - a.created);
  const card = (x: { id: string; title: string; note: string; project: string | null }, extra?: string) => <button className="nc" key={x.id} onClick={() => openItem(x.id)}><b>{x.title || 'Naamloos'}</b><p>{x.note || 'Leeg'}</p><small className="mut"><Sq p={x.project} />{d.pr.get(x.project ?? '')?.name ?? 'Geen project'}{extra && `, ${extra}`}</small></button>;
  const add = () => { const n: Note = { id: uid(), title: '', project: null, note: '', checks: [], created: Date.now() }; save('note', n); openItem(n.id); };
  return <section className="page"><Head title="Notities"><button className="btn k" onClick={add}><I n="plus" s={16} />Nieuwe notitie</button></Head>
    {d.notes.length ? <div className="notes">{d.notes.map(n => card(n))}</div> : <Empty title="Nog geen losse notities">Handig voor ideeën die nog geen taak zijn. Je kunt er later altijd een blokje van maken.</Empty>}
    {withNote.length > 0 && <><h2>Bij je blokjes</h2><div className="notes">{withNote.map(t => card(t, t.date ? kort(t.date) : undefined))}</div></>}</section>;
};

export const flip = (h: Habit, day: string) => { const days = { ...h.days }; if (days[day]) delete days[day]; else days[day] = 1; save('habit', { ...h, days } as Habit); };
const streak = (h: Habit) => { let d = today(), n = 0; if (!h.days[d]) d = addDays(d, -1); while (h.days[d]) { n++; d = addDays(d, -1); } return n; };
export const Gewoontes = () => {
  const d = useData(), t0 = today(), [name, setName] = useState(''), week = range(addDays(t0, -6), 7), month = range(addDays(t0, -29), 30);
  const add = (e: React.FormEvent) => { e.preventDefault(); if (!name.trim()) return; save('habit', { id: uid(), name: name.trim(), days: {}, order: Date.now() } as Habit); setName(''); };
  return <section className="page"><Head title="Gewoontes" sub="Vink af wat je deed." />
    <form className="row addf" onSubmit={add}><input value={name} onChange={e => setName(e.target.value)} placeholder="Nieuwe gewoonte, zoals lezen" aria-label="Nieuwe gewoonte" /><button className="btn k">Toevoegen</button></form>
    {!d.habits.length && <Empty title="Nog geen gewoontes">Kies er één of twee om mee te beginnen.</Empty>}
    {d.habits.map(h => { const s = streak(h); return <div className="card hb" key={h.id}><div className="row"><input className="hn" value={h.name} aria-label="Naam" onChange={e => save('habit', { ...h, name: e.target.value } as Habit)} /><span className="mut num">{s > 1 ? `${s} dagen op rij` : ''}</span><button className="ib" aria-label={`${h.name} verwijderen`} onClick={() => del(h.id, 'Gewoonte')}><I n="bin" /></button></div>
      <div className="hw">{week.map(x => <button key={x} aria-pressed={!!h.days[x]} aria-label={dag(x)} className={h.days[x] ? 'on' : ''} onClick={() => flip(h, x)}>{DK[dow(x)]}<b>{dt(x).getDate()}</b></button>)}</div>
      <div className="ticks" role="img" aria-label={`${month.filter(x => h.days[x]).length} van de laatste 30 dagen`}>{month.map(x => <i key={x} className={h.days[x] ? 'on' : ''} />)}<span className="mut num">{month.filter(x => h.days[x]).length} van 30</span></div></div>; })}</section>;
};

export const Terugblik = () => {
  const d = useData(), [mon, setMon] = useState(monday(today())), end = addDays(mon, 6), now = nowMin(), t0 = today();
  const done = d.tasks.filter(t => t.status === KLAAR && (() => { const x = t.date ? t.end ?? t.date : null; return x ? x >= mon && x <= end : t.doneAt != null && t.doneAt >= dt(mon).setHours(0) && t.doneAt < dt(addDays(mon, 7)).setHours(0); })());
  const min = (t: Task) => t.spent > 60 ? t.spent / 60 : t.dur * 30, sum = (l: Task[]) => l.reduce((a, t) => a + min(t), 0);
  const w = sum(done.filter(t => t.area === 'werk')), p = sum(done.filter(t => t.area === 'prive')), all = w + p;
  const per = [...new Set(done.map(t => t.project))].map(id => ({ id, m: sum(done.filter(t => t.project === id)) })).sort((a, b) => b.m - a.m), max = per[0]?.m ?? 1;
  const missed = d.tasks.filter(t => t.date && t.status !== KLAAR && t.date >= mon && (t.end ?? t.date) <= end && ((t.end ?? t.date) < t0 || (t.date === t0 && t.start != null && t.start + t.dur * 30 < now)));
  const track = done.filter(t => t.spent > 60);
  return <section className="page"><Head title={`Week ${weekNo(mon)}`} sub={`${mon.slice(5, 7) === end.slice(5, 7) ? dt(mon).getDate() : dag(mon).split(' ').slice(1).join(' ')} tot en met ${dag(end).split(' ').slice(1).join(' ')}`}><div className="row nav-date"><button className="btn ic" aria-label="Vorige week" onClick={() => setMon(addDays(mon, -7))}><I n="l" s={16} /></button><button className="btn ic" aria-label="Volgende week" disabled={diff(mon, t0) < 7} onClick={() => setMon(addDays(mon, 7))}><I n="r" s={16} /></button></div></Head>
    {!done.length ? <Empty title="Nog niets afgerond deze week">Zodra je blokjes op Klaar zet, zie je hier waar je tijd heen ging.</Empty> : <>
      <div className="wp"><div style={{ flex: Math.max(w, 1) }} hidden={!w}><i style={{ background: '#17181b' }} />Werk <b className="num">{duur(w)}</b></div><div style={{ flex: Math.max(p, 1) }} hidden={!p}><i style={{ background: '#a3a7af' }} />Privé <b className="num">{duur(p)}</b></div></div>
      <p className="mut">{done.length} {done.length === 1 ? 'blokje' : 'blokjes'} klaar, samen {duur(all)}. {track.length ? `Bij ${track.length} telt de echte tijd van de timer, bij de rest de geplande duur.` : 'Geteld met de geplande duur. Start je een blokje, dan telt de echte tijd.'}</p>
      <h2>Per project</h2><div className="pb">{per.map((x, i) => <div key={x.id ?? '-'}><span className="el"><Sq p={x.id} />{d.pr.get(x.id ?? '')?.name ?? 'Geen project'}</span><div><i style={{ width: `${x.m / max * 100}%`, background: kleur(x.id)[0], '--i': i } as React.CSSProperties} /></div><b className="num">{duur(x.m)}</b></div>)}</div></>}
    {missed.length > 0 && <><h2>Niet afgekomen</h2><Rows tasks={missed} /></>}</section>;
};

type Bip = Event & { prompt: () => Promise<void> };
let bip: Bip | null = null; const bipSubs = new Set<() => void>();
addEventListener('beforeinstallprompt', e => { e.preventDefault(); bip = e as Bip; bipSubs.forEach(f => f()); });
const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const ios = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const Instellingen = () => {
  const d = useData(), s = useSync(), [, re] = useState(0), [pair, setPair] = useState<{ code: string; expires: number } | null>(null), [code, setCode] = useState(''), [busy, setBusy] = useState(false), file = useRef<HTMLInputElement>(null);
  useEffect(() => { const f = () => re(x => x + 1); bipSubs.add(f); const i = setInterval(f, 5000); return () => { bipSubs.delete(f); clearInterval(i); }; }, []);
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); } catch (e) { toast(e instanceof Error && !(e instanceof TypeError) ? e.message : 'Geen verbinding. Probeer het zo nog eens.'); } finally { setBusy(false); } };
  const live = pair && pair.expires > Date.now() ? pair : null;
  const qr = (t: string) => { const q = qrcode(0, 'M'); q.addData(t); q.make(); return q.createDataURL(5, 0); };
  const status = { uit: 'Uit', bezig: 'Bezig met bijwerken', goed: 'Alles is bijgewerkt', offline: 'Offline, wordt later bijgewerkt', fout: 'Bijwerken lukte niet, ik probeer het zo weer' }[s.status];
  return <section className="page smal"><Head title="Instellingen" />
    <div className="card"><h2>Al je apparaten gelijk</h2>{s.token ? <><p>{status}.</p>
      {live ? <div className="pair"><img src={qr(`${location.origin}/#koppel=${live.code}`)} alt="QR-code om te koppelen" width="132" height="132" /><div><b className="code num">{live.code.slice(0, 4)} {live.code.slice(4)}</b><p className="mut">Open Blokje op het andere apparaat, ga naar Instellingen en vul deze code in. Op Android en pc kun je ook de QR-code scannen. De code werkt één keer, tot {hm(new Date(live.expires).getHours() * 60 + new Date(live.expires).getMinutes())}.</p></div></div>
        : <button className="btn k" disabled={busy} onClick={() => run(async () => setPair(await pairCode()))}>Apparaat toevoegen</button>}
      <div className="row"><button className="btn" disabled={busy} onClick={() => run(syncNow)}>Nu bijwerken</button><button className="btn" disabled={busy} onClick={() => { if (confirm('Dit apparaat loskoppelen? Je gegevens blijven hier staan, maar worden niet meer bijgewerkt.')) void run(async () => { await leave(); setPair(null); }); }}>Loskoppelen</button></div></>
      : <><p className="mut">Nu staat alles alleen op dit apparaat. Zet dit aan om ook op je telefoon of pc verder te kunnen.</p><button className="btn k" disabled={busy} onClick={() => run(createSpace)}>Zet aan</button>
        <form className="row addf" onSubmit={e => { e.preventDefault(); void run(async () => { await join(code); setCode(''); toast('Gekoppeld'); }); }}><input value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="Code van je andere apparaat" aria-label="Koppelcode" autoCapitalize="characters" autoComplete="off" spellCheck={false} /><button className="btn" disabled={busy || code.replace(/\W/g, '').length !== 8}>Koppel</button></form></>}</div>
    <div className="card"><h2>Herinneringen</h2>{!canNotify() ? <p className="mut">{ios && !standalone ? 'Op je iPhone werken meldingen pas als Blokje op je beginscherm staat.' : 'Deze browser ondersteunt geen meldingen.'}</p> : s.push ? <><p>Staan aan. {localStorage.getItem('meldingen') === '2' ? 'Je krijgt ze ook als Blokje dicht is.' : `Je krijgt ze zolang Blokje open is. ${s.token ? 'Blokje probeert ze ook te laten werken als het dicht is.' : 'Zet hierboven je apparaten gelijk om ze altijd te krijgen.'}`}</p><button className="btn" onClick={() => run(disablePush)}>Zet uit</button></> : <><p className="mut">Een melding vlak voordat een blokje begint.</p><button className="btn k" disabled={busy} onClick={() => run(async () => { toast(await enablePush() === 'push' ? 'Herinneringen staan aan' : 'Aan, zolang Blokje open is'); })}>Zet aan</button></>}</div>
    {!standalone && <div className="card"><h2>Installeer Blokje</h2>{bip ? <button className="btn k" onClick={async () => { await bip!.prompt(); bip = null; re(x => x + 1); }}>Installeer</button> : <p className="mut">{ios ? 'Open Blokje in Safari, tik op Deel en kies Zet op beginscherm. Koppel daarna vanuit de geïnstalleerde app.' : 'Kies in het menu van Chrome of Edge voor Installeren. Op Android heet het ook wel Toevoegen aan startscherm.'}</p>}</div>}
    <div className="card"><h2>Je dag</h2><p className="mut">Hierbinnen zoekt Blokje vrije plekken en telt het je blokjes.</p><div className="row"><input type="time" step={1800} aria-label="Begin van je dag" value={hm(d.settings.dayStart)} onChange={e => { const v = e.target.value && parseHm(e.target.value); if (v !== '' && v < d.settings.dayEnd) save('settings', { ...d.settings, dayStart: v }); }} /><span>tot</span><input type="time" step={1800} aria-label="Einde van je dag" value={hm(d.settings.dayEnd)} onChange={e => { const v = e.target.value && parseHm(e.target.value); if (v !== '' && v > d.settings.dayStart) save('settings', { ...d.settings, dayEnd: v }); }} /></div></div>
    <div className="card"><h2>Back-up</h2><p className="mut">Eén bestand met alles erin.</p><div className="row"><button className="btn" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportAll()], { type: 'application/json' })); a.download = `blokje-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }}>Download</button><button className="btn" onClick={() => file.current?.click()}>Zet terug</button><input ref={file} type="file" accept=".json,application/json" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) try { toast(`${importAll(await f.text())} onderdelen teruggezet`); } catch { toast('Dit is geen back-up van Blokje'); } }} /></div></div></section>;
};

export const Meer = () => { const d = useData(); return <><div className="row"><Logo s={30} /><b>Blokje</b></div><div className="mm">{([['notities', 'note', 'Notities'], ['gewoontes', 'flame', 'Gewoontes'], ['terugblik', 'chart', 'Terugblik'], ['instellingen', 'gear', 'Instellingen']] as const).map(([v, i, l]) => <button key={v} className="nv" onClick={() => go(v)}><I n={i} />{l}</button>)}</div><h2>Projecten</h2><div className="mm">{d.projects.map(p => <button key={p.id} className="nv" onClick={() => go('taken', p.id)}><Sq p={p.id} />{p.name || 'Naamloos project'}</button>)}<button className="nv" onClick={() => newProject('prive', d.projects.length)}><I n="plus" />Nieuw project</button></div></>; };
