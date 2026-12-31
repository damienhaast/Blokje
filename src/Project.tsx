import { useEffect, useRef, useState } from 'react';
import { type Area, type Category, KLEUR, type Project, uid } from './model.ts';
import { delCat, delProject, getData, getUi, go, save, setTask, setUi, standaard, toCat, useData, useUi } from './store.ts';
import { I, paint, Sq, Thumb } from './ui.tsx';

const NAMEN = ['Groenblauw', 'Roze', 'Oker', 'Blauw', 'Paars', 'Rood', 'Groen', 'Grijs'];
export const newProject = (area: Area = standaard()) => setUi({ edit: { soort: 'project', area } });
export const editProject = (p: Project) => setUi({ edit: { soort: 'project', id: p.id, area: p.area } });
export const newCat = () => setUi({ edit: { soort: 'cat', area: '' } });
export const editCat = (c: Category) => setUi({ edit: { soort: 'cat', id: c.id, area: c.id } });

type Edit = { soort: 'project' | 'cat'; id?: string; area: Area };
const close = () => setUi({ edit: null });

/** Eén venster om een project of categorie te maken of aan te passen. Pas bij Bewaar verandert er iets. */
export const ProjectEdit = () => {
  const { edit } = useUi(), dlg = useRef<HTMLDialogElement>(null), [last, setLast] = useState<Edit | null>(null);
  if (edit && edit !== last) setLast(edit);
  const n = useRef(new WeakMap<Edit, string>()), key = (e: Edit) => { let k = n.current.get(e); if (!k) n.current.set(e, k = uid()); return k; };
  useEffect(() => { if (!edit) dlg.current?.close(); }, [edit]);
  const what = last?.soort === 'cat' ? 'categorie' : 'project';
  return <dialog ref={dlg} className="quick pe" aria-label={last?.id ? `${what === 'project' ? 'Project' : 'Categorie'} aanpassen` : `Nieuw${what === 'project' ? '' : 'e'} ${what}`} onClose={() => { if (getUi().edit) close(); }} onClick={e => { if (e.target === dlg.current) close(); }}>{last && <Form key={key(last)} edit={last} dlg={dlg} />}</dialog>;
};
const Form = ({ edit, dlg }: { edit: Edit; dlg: React.RefObject<HTMLDialogElement | null> }) => {
  const d = useData(), name = useRef<HTMLInputElement>(null), isNew = !edit.id, cat = edit.soort === 'cat';
  const [p, set] = useState<{ name: string; color: number; area: Area }>(() => {
    const g = getData(), old = edit.id ? (cat ? g.cat : g.pr).get(edit.id) : undefined, used = (cat ? g.cats : g.projects).map(x => x.color);
    return { name: old?.name ?? '', color: old?.color ?? [0, 1, 2, 3, 4, 5, 6].find(c => !used.includes(c)) ?? used.length % 7, area: edit.area };
  });
  // De naam staat meteen geselecteerd, zodat je er zo overheen typt.
  useEffect(() => { if (!dlg.current?.open) dlg.current?.showModal(); name.current?.focus(); name.current?.select(); }, [dlg]);
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); const clean = p.name.trim(); if (!clean) return name.current?.focus();
    close();
    if (cat) {
      const old = edit.id ? d.cat.get(edit.id) : undefined;
      return save('category', { id: old?.id ?? uid(), name: clean, color: p.color, order: old?.order ?? Math.max(-1, ...d.cats.map(x => x.order)) + 1 });
    }
    const old = edit.id ? d.pr.get(edit.id) : undefined;
    if (old) {
      save('project', { ...old, ...p, name: clean });
      if (old.area !== p.area) d.tasks.filter(t => t.project === old.id).forEach(t => setTask(t.id, { area: p.area }));
    } else { const id = uid(); save('project', { ...p, name: clean, id, order: Math.max(-1, ...d.projects.map(x => x.order)) + 1 }); go('taken', id); }
  };
  const weg = () => { const id = edit.id!; close(); if (cat) return delCat(id); if (getUi().project === id) go('taken'); delProject(id); };
  return <form onSubmit={submit} style={paint(p.color)}>
    <div className="pk"><i className={`groot ${cat ? 'rond' : ''}`} aria-hidden /><input ref={name} value={p.name} maxLength={60} onChange={e => set({ ...p, name: e.target.value })} placeholder={cat ? 'Naam van je categorie' : 'Naam van je project'} aria-label={cat ? 'Categorienaam' : 'Projectnaam'} enterKeyHint="done" autoComplete="off" /></div>
    <span className="mut">Kleur</span>
    <div className="kl" role="group" aria-label="Kleur">{KLEUR.map((k, i) => <button type="button" key={k[0]} aria-label={NAMEN[i]} aria-pressed={p.color === i} style={{ background: k[0] }} className={p.color === i ? 'on' : ''} onClick={() => set({ ...p, color: i })} />)}<Thumb /></div>
    {!cat && <><span className="mut">Onder categorie</span>
      <div className="cats" role="group" aria-label="Categorie">{d.cats.map(c => <button type="button" key={c.id} aria-pressed={p.area === c.id} className={p.area === c.id ? 'on' : ''} onClick={() => set({ ...p, area: c.id })}><Sq p={{ project: null, area: c.id }} />{c.name}</button>)}</div></>}
    {!cat && !isNew && <button type="button" className="tekst" onClick={() => { close(); if (getUi().project === edit.id) go('taken'); toCat(edit.id!); }}>Maak hier een categorie van</button>}
    <div className="row voet">{!isNew && (!cat || d.cats.length > 1) && <button type="button" className="btn ic" aria-label={cat ? 'Categorie verwijderen' : 'Project verwijderen'} title="Verwijderen" onClick={weg}><I n="bin" /></button>}
      <div className="sp" /><button type="button" className="btn" onClick={close}>Annuleer</button><button className="btn k" disabled={!p.name.trim()}>{isNew ? cat ? 'Maak categorie' : 'Maak project' : 'Bewaar'}</button></div>
  </form>;
};
