import { useEffect, useRef, useState } from 'react';
import { type Area, KLEUR, type Project, uid } from './model.ts';
import { delProject, getData, getUi, go, save, setTask, setUi, useData, useUi } from './store.ts';
import { I, paint, Seg, Thumb } from './ui.tsx';

const NAMEN = ['Groenblauw', 'Roze', 'Oker', 'Blauw', 'Paars', 'Rood', 'Groen', 'Grijs'];
export const newProject = (area: Area) => setUi({ edit: { area } });
export const editProject = (p: Project) => setUi({ edit: { id: p.id, area: p.area } });

type Edit = { id?: string; area: Area };
const close = () => setUi({ edit: null });

/** Eén venster om een project te maken of aan te passen. Pas bij Bewaar verandert er iets. */
export const ProjectEdit = () => {
  const { edit } = useUi(), dlg = useRef<HTMLDialogElement>(null), [last, setLast] = useState<Edit | null>(null);
  if (edit && edit !== last) setLast(edit);
  const n = useRef(new WeakMap<Edit, string>()), key = (e: Edit) => { let k = n.current.get(e); if (!k) n.current.set(e, k = uid()); return k; };
  useEffect(() => { if (!edit) dlg.current?.close(); }, [edit]);
  return <dialog ref={dlg} className="quick pe" aria-label={last?.id ? 'Project aanpassen' : 'Nieuw project'} onClose={() => { if (getUi().edit) close(); }} onClick={e => { if (e.target === dlg.current) close(); }}>{last && <Form key={key(last)} edit={last} dlg={dlg} />}</dialog>;
};
const Form = ({ edit, dlg }: { edit: Edit; dlg: React.RefObject<HTMLDialogElement | null> }) => {
  const d = useData(), name = useRef<HTMLInputElement>(null), isNew = !edit.id;
  const [p, set] = useState<Omit<Project, 'id' | 'order'>>(() => {
    const old = edit.id ? getData().pr.get(edit.id) : undefined, used = getData().projects.map(x => x.color);
    return old ? { name: old.name, color: old.color, area: old.area } : { name: '', color: [0, 1, 2, 3, 4, 5, 6].find(c => !used.includes(c)) ?? used.length % 7, area: edit.area };
  });
  // De naam staat meteen geselecteerd, zodat je er zo overheen typt.
  useEffect(() => { if (!dlg.current?.open) dlg.current?.showModal(); name.current?.focus(); name.current?.select(); }, [dlg]);
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); const clean = p.name.trim(); if (!clean) return name.current?.focus();
    const old = edit.id ? d.pr.get(edit.id) : undefined;
    if (old) {
      save('project', { ...old, ...p, name: clean });
      if (old.area !== p.area) d.tasks.filter(t => t.project === old.id).forEach(t => setTask(t.id, { area: p.area }));
      close();
    } else { const id = uid(); save('project', { ...p, name: clean, id, order: Math.max(-1, ...d.projects.map(x => x.order)) + 1 }); close(); go('taken', id); }
  };
  return <form onSubmit={submit} style={paint(p.color)}>
      <div className="pk"><i className="groot" aria-hidden /><input ref={name} value={p.name} maxLength={60} onChange={e => set({ ...p, name: e.target.value })} placeholder="Naam van je project" aria-label="Projectnaam" enterKeyHint="done" autoComplete="off" /></div>
      <span className="mut">Kleur</span>
      <div className="kl" role="group" aria-label="Kleur">{KLEUR.map((k, i) => <button type="button" key={k[0]} aria-label={NAMEN[i]} aria-pressed={p.color === i} style={{ background: k[0] }} className={p.color === i ? 'on' : ''} onClick={() => set({ ...p, color: i })} />)}<Thumb /></div>
      <span className="mut">Hoort bij</span>
      <Seg<Area> label="Soort" value={p.area} options={[['werk', 'Werk'], ['prive', 'Privé']]} onChange={area => set({ ...p, area })} />
      <div className="row voet">{!isNew && <button type="button" className="btn ic" aria-label="Project verwijderen" title="Verwijderen" onClick={() => { const id = edit.id; close(); if (!id) return; if (getUi().project === id) go('taken'); delProject(id); }}><I n="bin" /></button>}
        <div className="sp" /><button type="button" className="btn" onClick={close}>Annuleer</button><button className="btn k" disabled={!p.name.trim()}>{isNew ? 'Maak project' : 'Bewaar'}</button></div>
    </form>;
};
