import { useEffect, useRef, useState } from 'react';
import { type Area, type Category, type Habit, isAfs, KLAAR, KLEUR, MOMENT, type Project, uid, vrijeKleur } from './model.ts';
import { Fold, useFold } from './motion.tsx';
import { cap, DK } from './dates.ts';
import { del, delCat, delProject, getData, getUi, go, save, setTask, setUi, standaard, toCat, useData, useUi } from './store.ts';
import { I, paint, Seg, Sq, Thumb, tint } from './ui.tsx';

const NAMEN = ['Groenblauw', 'Roze', 'Oker', 'Blauw', 'Paars', 'Rood', 'Groen', 'Grijs'];
export const newProject = (area: Area = standaard()) => setUi({ edit: { soort: 'project', area } });
export const editProject = (p: Project) => setUi({ edit: { soort: 'project', id: p.id, area: p.area } });
export const newCat = () => setUi({ edit: { soort: 'cat', area: '' } });
export const editCat = (c: Category) => setUi({ edit: { soort: 'cat', id: c.id, area: c.id } });

export const newRoutine = () => setUi({ edit: { soort: 'routine', area: '' } });
export const editRoutine = (h: Habit) => setUi({ edit: { soort: 'routine', id: h.id, area: '' } });

/** Een categorie in het menu. De naam opent alle taken en de projecten, het pijltje klapt alleen de projecten in of uit. */
export const CatGroep = ({ c, sheet }: { c: Category; sheet?: boolean }) => {
  const d = useData(), { project, cat } = useUi(), [shut, fold] = useFold(`cat:${c.id}`), list = d.projects.filter(p => p.area === c.id), open = d.tasks.filter(t => !isAfs(t) && t.status !== KLAAR && t.area === c.id);
  // Ingeklapt neemt de categorie de markering van het open project over.
  const on = cat === c.id || (shut && list.some(p => p.id === project));
  // Openen klapt de projecten uit; nog een klik op dezelfde categorie klapt ze in of weer uit.
  const klik = () => { const hier = cat === c.id; if (list.length && (hier || shut)) fold(); if (!hier) go('taken', null, c.id); };
  return <div className="catg"><div className="cath">{list.length ? <button className="ib klap" aria-expanded={!shut} aria-label={`Projecten van ${c.name}`} title={shut ? 'Uitklappen' : 'Inklappen'} onClick={fold}><I n="down" s={15} /></button> : <span className="klap" />}
    <div className="nvr"><button className={`cn ${on ? 'on' : ''}`} aria-current={cat === c.id ? 'page' : undefined} onClick={klik}><Sq p={{ project: null, area: c.id }} /><span className="el">{c.name}</span>{open.length > 0 && <em key={open.length}>{open.length}</em>}</button>{!sheet && <button className="ib" aria-label={`${c.name} aanpassen`} title="Aanpassen" onClick={() => editCat(c)}><I n="pen" s={15} /></button>}</div>
    <button className="ib" aria-label={`Nieuw project in ${c.name}`} title="Nieuw project" onClick={() => { if (shut) fold(); newProject(c.id); }}><I n="plus" s={sheet ? 18 : 15} /></button></div>
    <Fold shut={shut}><div className={sheet ? 'mm' : ''}>{list.map(p => { const n = open.filter(t => t.project === p.id).length; return <div key={p.id} className="nvr"><button className={`nv ${project === p.id && !shut ? 'on' : ''}`} onClick={() => go('taken', p.id)} onDoubleClick={() => editProject(p)}><Sq p={p.id} /><span className="el">{p.name || 'Naamloos project'}</span>{n > 0 && <em key={n}>{n}</em>}</button>{!sheet && <button className="ib" aria-label={`${p.name} aanpassen`} title="Aanpassen" onClick={() => editProject(p)}><I n="pen" s={15} /></button>}</div>; })}</div></Fold></div>;
};

type Edit = { soort: 'project' | 'cat' | 'routine'; id?: string; area: Area };
const close = () => setUi({ edit: null });

/** Eén venster om een project of categorie te maken of aan te passen. Pas bij Bewaar verandert er iets. */
export const ProjectEdit = () => {
  const { edit } = useUi(), dlg = useRef<HTMLDialogElement>(null), [last, setLast] = useState<Edit | null>(null);
  if (edit && edit !== last) setLast(edit);
  const n = useRef(new WeakMap<Edit, string>()), key = (e: Edit) => { let k = n.current.get(e); if (!k) n.current.set(e, k = uid()); return k; };
  useEffect(() => { if (!edit) dlg.current?.close(); }, [edit]);
  const what = last ? { cat: 'categorie', project: 'project', routine: 'routine' }[last.soort] : '';
  return <dialog ref={dlg} className="quick pe" aria-label={last?.id ? `${cap(what)} aanpassen` : `Nieuw${what === 'project' ? '' : 'e'} ${what}`} onClose={() => { if (getUi().edit) close(); }} onClick={e => { if (e.target === dlg.current) close(); }}>{last && (last.soort === 'routine' ? <RoutineForm key={key(last)} id={last.id} dlg={dlg} /> : <Form key={key(last)} edit={last} dlg={dlg} />)}</dialog>;
};
type Dlg = React.RefObject<HTMLDialogElement | null>;
// De naam staat meteen geselecteerd, zodat je er zo overheen typt.
const useNaam = (dlg: Dlg) => { const name = useRef<HTMLInputElement>(null); useEffect(() => { if (!dlg.current?.open) dlg.current?.showModal(); name.current?.focus(); name.current?.select(); }, [dlg]); return name; };
const Cats = ({ value, onChange, geen }: { value: Area | null; onChange: (v: Area | null) => void; geen?: boolean }) => <div className="cats" role="group" aria-label="Categorie">{geen && <button type="button" aria-pressed={!value} className={value ? '' : 'on'} onClick={() => onChange(null)}>Geen</button>}{getData().cats.map(c => <button type="button" key={c.id} aria-pressed={value === c.id} className={value === c.id ? 'on' : ''} onClick={() => onChange(c.id)}><Sq p={{ project: null, area: c.id }} />{c.name}</button>)}</div>;

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const RoutineForm = ({ id, dlg }: { id?: string; dlg: Dlg }) => {
  const name = useNaam(dlg), old = id ? getData().habits.find(h => h.id === id) : undefined;
  const [h, set] = useState<Habit>(() => old ? { ...old, area: getData().cat.has(old.area ?? '') ? old.area : null } : { id: uid(), name: '', days: {}, order: Date.now(), moment: 0, area: null });
  const on = h.on?.length ? h.on : WEEK, kies = (x: number) => { const n = on.includes(x) ? on.filter(y => y !== x) : [...on, x]; if (n.length) set({ ...h, on: n.length === 7 ? null : n }); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); const clean = h.name.trim(); if (!clean) return name.current?.focus();
    // Wat intussen is afgevinkt, ook op een ander apparaat, blijft staan.
    close(); save('habit', { ...h, name: clean, days: getData().habits.find(x => x.id === h.id)?.days ?? h.days });
  };
  return <form onSubmit={submit} style={tint({ project: null, area: h.area ?? undefined })}>
    <div className="pk"><i className="groot rond" aria-hidden /><input ref={name} value={h.name} maxLength={60} onChange={e => set({ ...h, name: e.target.value })} placeholder="Naam van je routine" aria-label="Naam van je routine" enterKeyHint="done" autoComplete="off" /></div>
    <span className="mut">Hoe vaak</span>
    <Seg<'dagen' | 'week'> label="Hoe vaak" value={h.keer ? 'week' : 'dagen'} options={[['dagen', 'Op vaste dagen'], ['week', 'Aantal per week']]} onChange={v => set({ ...h, keer: v === 'week' ? h.keer || 2 : null })} />
    {h.keer ? <div className="wd" role="group" aria-label="Keer per week">{[1, 2, 3, 4, 5, 6].map(x => <button type="button" key={x} aria-pressed={h.keer === x} className={h.keer === x ? 'on' : ''} onClick={() => set({ ...h, keer: x })}>{x}×</button>)}</div>
    : <><div className="wd" role="group" aria-label="Dagen">{WEEK.map(x => <button type="button" key={x} aria-pressed={on.includes(x)} className={on.includes(x) ? 'on' : ''} onClick={() => kies(x)}>{DK[x]}</button>)}</div>
    <span className="mut">Wanneer</span>
    <Seg label="Wanneer" value={String(h.moment ?? 0)} options={[1, 2, 3, 0].map(m => [String(m), MOMENT[m]] as [string, string])} onChange={m => set({ ...h, moment: +m })} /></>}
    <span className="mut">Categorie</span><Cats geen value={h.area ?? null} onChange={area => set({ ...h, area })} />
    <div className="row voet">{old && <button type="button" className="btn ic" aria-label="Routine verwijderen" title="Verwijderen" onClick={() => { close(); del(old.id, 'Routine'); }}><I n="bin" /></button>}
      <div className="sp" /><button type="button" className="btn" onClick={close}>Annuleer</button><button className="btn k" disabled={!h.name.trim()}>{old ? 'Bewaar' : 'Maak routine'}</button></div>
  </form>;
};
const Form = ({ edit, dlg }: { edit: Edit; dlg: Dlg }) => {
  const d = useData(), name = useNaam(dlg), isNew = !edit.id, cat = edit.soort === 'cat';
  const [p, set] = useState<{ name: string; color: number; area: Area }>(() => {
    const g = getData(), old = edit.id ? (cat ? g.cat : g.pr).get(edit.id) : undefined;
    return { name: old?.name ?? '', color: (old as Category | undefined)?.color ?? vrijeKleur(g.cats), area: edit.area };
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); const clean = p.name.trim(); if (!clean) return name.current?.focus();
    close();
    if (cat) {
      const old = edit.id ? d.cat.get(edit.id) : undefined;
      return save('category', { id: old?.id ?? uid(), name: clean, color: p.color, order: old?.order ?? Math.max(-1, ...d.cats.map(x => x.order)) + 1 });
    }
    const old = edit.id ? d.pr.get(edit.id) : undefined;
    if (old) {
      save('project', { ...old, area: p.area, name: clean });
      if (old.area !== p.area) d.tasks.filter(t => t.project === old.id).forEach(t => setTask(t.id, { area: p.area }));
    } else { const id = uid(); save('project', { name: clean, area: p.area, id, order: Math.max(-1, ...d.projects.map(x => x.order)) + 1 }); go('taken', id); }
  };
  const weg = () => { const id = edit.id!; close(); if (cat) { if (getUi().cat === id) go('taken'); return delCat(id); } if (getUi().project === id) go('taken'); delProject(id); };
  return <form onSubmit={submit} style={cat ? paint(p.color) : tint({ project: null, area: p.area })}>
    <div className="pk"><i className={`groot ${cat ? 'rond' : ''}`} aria-hidden /><input ref={name} value={p.name} maxLength={60} onChange={e => set({ ...p, name: e.target.value })} placeholder={cat ? 'Naam van je categorie' : 'Naam van je project'} aria-label={cat ? 'Categorienaam' : 'Projectnaam'} enterKeyHint="done" autoComplete="off" /></div>
    {cat && <><span className="mut">Kleur, ook voor de projecten eronder</span>
    <div className="kl" role="group" aria-label="Kleur">{KLEUR.map((k, i) => <button type="button" key={k[0]} aria-label={NAMEN[i]} aria-pressed={p.color === i} style={{ background: k[0] }} className={p.color === i ? 'on' : ''} onClick={() => set({ ...p, color: i })} />)}<Thumb /></div></>}
    {!cat && <><span className="mut">Onder categorie</span>
      <Cats value={p.area} onChange={a => set({ ...p, area: a! })} /></>}
    {!cat && !isNew && <button type="button" className="tekst" onClick={() => { close(); if (getUi().project === edit.id) go('taken'); toCat(edit.id!); }}>Maak hier een categorie van</button>}
    <div className="row voet">{!isNew && (!cat || d.cats.length > 1) && <button type="button" className="btn ic" aria-label={cat ? 'Categorie verwijderen' : 'Project verwijderen'} title="Verwijderen" onClick={weg}><I n="bin" /></button>}
      <div className="sp" /><button type="button" className="btn" onClick={close}>Annuleer</button><button className="btn k" disabled={!p.name.trim()}>{isNew ? cat ? 'Maak categorie' : 'Maak project' : 'Bewaar'}</button></div>
  </form>;
};
