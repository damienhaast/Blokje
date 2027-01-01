import { useSyncExternalStore } from 'react';
import { type Area, CATS, vrijeKleur, type Category, type Habit, type Note, type Project, type Settings, type Task, geweest, isAfs, KLAAR, labelNaam, labels, type Label, newTask, remindAt, stap, STATUS, successor, uid } from './model.ts';
import { today } from './dates.ts';

export type Kind = 'task' | 'project' | 'category' | 'note' | 'habit' | 'settings';
type Doc = { id: string; kind: Kind } & Record<string, unknown>;
type Rec = { id: string; data: Doc; updated: number; deleted: 0 | 1; dirty: 0 | 1 };

// ---- IndexedDB
let db: IDBDatabase | null = null;
const open = () => new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open('blokje', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('items', { keyPath: 'id' }); r.result.createObjectStore('meta'); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const done = (t: IDBTransaction) => new Promise<void>((res, rej) => { t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error); });
const all = (s: string) => new Promise<unknown[]>((res, rej) => { const r = db!.transaction(s).objectStore(s).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
export const getMeta = <T,>(k: string) => new Promise<T | undefined>((res, rej) => { if (!db) return res(undefined); const r = db.transaction('meta').objectStore('meta').get(k); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
export const setMeta = async (k: string, v: unknown) => { if (!db) return; const t = db.transaction('meta', 'readwrite'); if (v === undefined) t.objectStore('meta').delete(k); else t.objectStore('meta').put(v, k); await done(t); };

// ---- Gegevens in het geheugen
const recs = new Map<string, Rec>();
const subs = new Set<() => void>();
const channel = 'BroadcastChannel' in self ? new BroadcastChannel('blokje') : null;
export type Data = { cats: Category[]; cat: Map<string, Category>; projects: Project[]; tasks: Task[]; notes: Note[]; habits: Habit[]; settings: Settings; byId: Map<string, Task>; pr: Map<string, Project> };
let data: Data;
const build = () => {
  const by = <T,>(k: Kind) => [...recs.values()].filter(r => !r.deleted && r.data.kind === k).map(r => r.data as unknown as T);
  const tasks = by<Task>('task'), projects = by<Project>('project').sort((a, b) => a.order - b.order);
  // Werk en Privé bestaan ook zonder dat ze ooit zijn aangepast, tenzij je ze hebt verwijderd.
  const cats = [...CATS.filter(c => !recs.has(c.id)), ...by<Category>('category')].sort((a, b) => a.order - b.order);
  data = {
    cats, cat: new Map(cats.map(c => [c.id, c])), tasks, projects, notes: by<Note>('note').sort((a, b) => b.created - a.created), habits: by<Habit>('habit').sort((a, b) => a.order - b.order),
    settings: by<Settings>('settings')[0] ?? { id: 'settings', dayStart: 540, dayEnd: 1020 },
    byId: new Map(tasks.map(t => [t.id, t])), pr: new Map(projects.map(p => [p.id, p])),
  };
};
build();
const emit = () => { build(); subs.forEach(f => f()); };
const listen = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useData = () => useSyncExternalStore(listen, () => data);
export const getData = () => data;

let onDirty = () => {};
export const whenDirty = (f: () => void) => { onDirty = f; };
const write = async (list: Rec[]) => {
  if (!db) return;
  const t = db.transaction('items', 'readwrite');
  for (const r of list) t.objectStore('items').put(r);
  await done(t).catch(() => toast('Opslaan lukt niet. Is de opslag van je apparaat vol?'));
  channel?.postMessage(1);
};
const put = (docs: Doc[], deleted: 0 | 1 = 0) => {
  const list = docs.map(d => { const old = recs.get(d.id); const r: Rec = { id: d.id, data: d, updated: Math.max(Date.now(), (old?.updated ?? 0) + 1), deleted, dirty: 1 }; recs.set(d.id, r); return r; });
  emit(); void write(list); onDirty();
};
// ---- Labels van taken
export const label = (k: number) => labelNaam(k, data.settings);
const zetLabels = (l: Label[], ...rest: Task[]) => put([{ ...data.settings, labels: l, kind: 'settings' }, ...rest.map(t => ({ ...t, kind: 'task' }))] as unknown as Doc[]);
export const naamLabel = (k: number, naam: string) => zetLabels(labels(data.settings).map(x => x.k === k ? { k, naam: naam === STATUS[k] ? '' : naam } : x));
/** Een nieuw nummer, ook anders dan dat van verwijderde labels die nog ergens in een taak staan. */
export const nieuwLabel = (naam: string) => { const l = labels(data.settings), k = Math.max(KLAAR, ...l.map(x => x.k), ...data.tasks.map(t => t.status)) + 1; zetLabels([...l.slice(0, -1), { k, naam }, l.at(-1)!]); };
/** Taken met dit label gaan terug naar Te doen. */
export const wisLabel = (k: number) => zetLabels(labels(data.settings).filter(x => x.k !== k), ...data.tasks.filter(t => t.status === k).map(t => ({ ...t, status: 0 })));
export const save = <T extends { id: string }>(kind: Kind, d: T) => put([{ ...d, kind } as unknown as Doc]);
export const remove = (id: string) => { const r = recs.get(id); if (r) put([r.data], 1); };
export const restore = (id: string) => { const r = recs.get(id); if (r) put([r.data], 0); };

export const setTask = (id: string, patch: Partial<Task>) => {
  const old = data.byId.get(id); if (!old) return;
  const t = { ...old, ...patch };
  if (patch.project !== undefined && patch.project) t.area = data.pr.get(patch.project)?.area ?? t.area;
  if (t.end && (!t.date || t.end <= t.date || t.start != null)) t.end = null;
  if (old.repeat && !t.repeat) t.deadline = null;
  if (t.repeat && t.date && t.deadline && t.deadline < t.date) t.deadline = patch.repeat ? null : t.date;
  if (t.repeat?.unit === 'maand' && patch.date) t.repeat = { ...t.repeat, dom: +patch.date.slice(8) };
  // Een verzette afspraak staat weer open. Is hij al geweest, dan sluit rondAf hem zo weer.
  if (isAfs(t) && ['soort', 'date', 'start', 'dur', 'end', 'repeat'].some(k => k in patch)) patch = { ...patch, status: t.status = 0 };
  if (patch.status !== undefined && patch.status !== old.status) {
    t.doneAt = patch.status === KLAAR ? Date.now() : null;
    if (patch.status === KLAAR) {
      if (focus?.id === id) { t.spent += Math.floor((Date.now() - focus.since) / 1000); setFocus(null); }
      const next = successor(old);
      if (next && !recs.has(next.id)) { put([{ ...t, repeat: null, deadline: null, kind: 'task' } as unknown as Doc, { ...next, kind: 'task' } as unknown as Doc]); return; }
      if (next) t.repeat = t.deadline = null;
    }
  }
  save('task', t);
};
/** Eén herinneringstijd voor alles. De server kent per blokje een moment, dus wat nog komt gaat opnieuw mee. */
export const setRemind = (remind: number) => put([{ ...data.settings, remind, kind: 'settings' }, ...data.tasks.filter(t => t.date && t.date >= today() && t.start != null && t.status !== KLAAR).map(t => ({ ...t, kind: 'task' }))] as unknown as Doc[]);
/** Afspraken die voorbij zijn sluiten vanzelf; een reeks schuift door naar de volgende keer. Wat je open hebt staan blijft met rust. */
export const rondAf = () => { for (const t of data.tasks) if (isAfs(t) && t.status !== KLAAR && t.id !== ui.open && geweest(t)) setTask(t.id, { status: KLAAR }); };
export const addTask = (o: Partial<Task>) => { const t = newTask(o); if (t.project) t.area = data.pr.get(t.project)?.area ?? t.area; save('task', t); return t; };
export const del = (id: string, what = 'Blokje') => { remove(id); toast(`${what} verwijderd`, () => restore(id)); };
/** De categorie voor iets nieuws: die je nu bekijkt, en anders Privé of de eerste. */
export const standaard = (): Area => ui.cat && data.cat.has(ui.cat) ? ui.cat : data.cat.has(ui.area) ? ui.area : data.cat.has('prive') ? 'prive' : data.cats[0]?.id ?? 'prive';
/** Een categorie weg: wat erin zat gaat naar de eerste andere. */
export const delCat = (id: string) => {
  const c = data.cat.get(id), to = data.cats.find(x => x.id !== id); if (!c || !to) return;
  const used = [...recs.values()].filter(r => !r.deleted && r.data.area === id);
  put(used.map(r => ({ ...r.data, area: to.id }))); put([{ ...c, kind: 'category' }], 1); if (ui.area === id) setUi({ area: 'alles' });
  toast(`${c.name} verwijderd, alles staat nu bij ${to.name}`, () => { put([{ ...c, kind: 'category' }]); put(used.filter(r => !recs.get(r.id)?.deleted).map(r => ({ ...recs.get(r.id)!.data, area: id }))); });
};
/** Van een project een categorie maken. De blokjes gaan mee. */
export const toCat = (id: string) => {
  const p = data.pr.get(id); if (!p) return;
  const cat = uid(), used = [...recs.values()].filter(r => !r.deleted && r.data.project === id);
  put([{ id: cat, kind: 'category', name: p.name, color: vrijeKleur(data.cats), order: Math.max(-1, ...data.cats.map(c => c.order)) + 1 }]);
  put(used.map(r => ({ ...r.data, project: null, ...(r.data.kind === 'task' ? { area: cat } : {}) }))); remove(id);
  toast(`${p.name} is nu een categorie`, () => { restore(id); put(used.filter(r => !recs.get(r.id)?.deleted).map(r => ({ ...recs.get(r.id)!.data, project: id, ...(r.data.kind === 'task' ? { area: p.area } : {}) }))); remove(cat); });
};
export const delProject = (id: string) => {
  const used = [...recs.values()].filter(r => !r.deleted && r.data.project === id);
  put(used.map(r => ({ ...r.data, project: null })));
  remove(id);
  toast('Project verwijderd, de blokjes blijven staan', () => { restore(id); put(used.filter(r => !recs.get(r.id)?.deleted).map(r => ({ ...recs.get(r.id)!.data, project: id }))); });
};

// ---- Voor de synchronisatie
export const dirtyRecs = (n: number) => [...recs.values()].filter(r => r.dirty).slice(0, n);
export const wire = (r: Rec) => ({ id: r.id, data: r.data, updated: r.updated, deleted: r.deleted, remind: !r.deleted && r.data.kind === 'task' ? remindAt(r.data as unknown as Task, data.settings) : null });
export const merge = async (sent: Rec[], incoming: { id: string; data: Doc; updated: number; deleted: 0 | 1 }[]) => {
  const out = new Map<string, Rec>();
  for (const s of sent) { const r = recs.get(s.id); if (r && r.updated === s.updated) { const c = { ...r, dirty: 0 as const }; recs.set(r.id, c); out.set(r.id, c); } }
  let changed = false;
  for (const i of incoming) {
    const r = recs.get(i.id);
    if (r && (r.dirty ? r.updated >= i.updated : r.updated === i.updated && r.deleted === i.deleted)) continue;
    const n: Rec = { ...i, dirty: 0 }; recs.set(i.id, n); out.set(i.id, n); changed = true;
  }
  if (out.size) await write([...out.values()]);
  if (changed) emit();
};
export const markAllDirty = async () => { for (const r of recs.values()) recs.set(r.id, { ...r, dirty: 1 }); await write([...recs.values()]); };

// ---- Back-up
export const exportAll = () => JSON.stringify({ app: 'blokje', versie: 1, items: [...recs.values()].filter(r => !r.deleted).map(r => r.data) }, null, 1);
export const importAll = (text: string) => {
  const j = JSON.parse(text);
  const kinds = ['task', 'project', 'category', 'note', 'habit', 'settings'];
  if (j?.app !== 'blokje' || !Array.isArray(j.items) || !j.items.every((d: Doc) => typeof d?.id === 'string' && kinds.includes(d.kind))) throw new Error('Dit is geen back-up van Blokje');
  put(j.items.map((d: Doc) => d.kind === 'task' ? { ...newTask(), ...d } as unknown as Doc : d));
  return j.items.length as number;
};

/** Leegt dit apparaat, bijvoorbeeld als er iemand anders inlogt. */
export const wipe = async () => {
  recs.clear();
  if (db) { const t = db.transaction('items', 'readwrite'); t.objectStore('items').clear(); await done(t); }
  emit();
  channel?.postMessage(1);
};
export const reload = async () => { recs.clear(); for (const r of await all('items') as Rec[]) recs.set(r.id, r); emit(); };
export const init = async () => {
  try {
    db = await open(); await reload();
    void navigator.storage?.persist?.();
  } catch { toast('Je browser staat opslaan niet toe. Wat je invoert verdwijnt als je sluit.'); }
  if (channel) channel.onmessage = () => { void reload(); };
};
/** Bij koppelen met een bestaande omgeving: voorbeeldprojecten die nog leeg zijn niet meenemen. */
export const dropEmptySeed = () => {
  if (data.tasks.length || data.notes.length || data.habits.length) return;
  for (const p of data.projects) remove(p.id);
};

// ---- Schermtoestand
export type View = 'agenda' | 'vandaag' | 'taken' | 'notities' | 'gewoontes' | 'terugblik' | 'instellingen';
export const VIEWS: View[] = ['agenda', 'vandaag', 'taken', 'notities', 'gewoontes', 'terugblik', 'instellingen'];
export type Mode = 'dag' | 'week' | 'maand';
export type Ui = { view: View; mode: Mode; anchor: string; area: Area; project: string | null; cat: Area | null; open: string | null; quick: null | 'nieuw' | 'zoek'; edit: null | { soort: 'project' | 'cat' | 'routine'; id?: string; area: Area }; tray: boolean; toast: null | { text: string; undo?: () => void } };
const load = <T,>(k: string, d: T, ok: (v: unknown) => boolean): T => { try { const v = JSON.parse(localStorage.getItem(k) ?? 'null'); return ok(v) ? v : d; } catch { return d; } };
const small = matchMedia('(max-width: 860px)').matches;
let ui: Ui = {
  view: 'agenda', mode: load<Mode>('mode', small ? 'dag' : 'week', v => ['dag', 'week', 'maand'].includes(v as string)), anchor: today(),
  area: load<Ui['area']>('area', 'alles', v => typeof v === 'string'), project: null, cat: null, open: null, quick: null, edit: null, tray: false, toast: null,
};
const uiSubs = new Set<() => void>();
export const useUi = () => useSyncExternalStore(f => { uiSubs.add(f); return () => { uiSubs.delete(f); }; }, () => ui);
export const getUi = () => ui;
export const setUi = (p: Partial<Ui>) => {
  ui = { ...ui, ...p };
  try { if (p.mode) localStorage.setItem('mode', JSON.stringify(p.mode)); if (p.area) localStorage.setItem('area', JSON.stringify(p.area)); } catch { /* privémodus */ }
  uiSubs.forEach(f => f());
};
let timer = 0;
export const toast = (text: string, undo?: () => void) => { clearTimeout(timer); setUi({ toast: { text, undo } }); timer = window.setTimeout(() => setUi({ toast: null }), undo ? 7000 : 4000); };

// De terugknop van telefoon en browser sluit eerst het open blokje.
type H = { view: View; project: string | null; cat: Area | null; open: string | null };
const snap = (): H => ({ view: ui.view, project: ui.project, cat: ui.cat, open: ui.open });
history.replaceState(snap(), '');
addEventListener('popstate', e => { const s = e.state as H | null; if (s) setUi({ ...s, quick: null, edit: null, tray: false }); });
export const go = (view: View, project: string | null = null, cat: Area | null = null) => { setUi({ view, project, cat, open: null, tray: false }); history.pushState(snap(), ''); };
export const openItem = (id: string) => { const was = ui.open; if (was === id) return; setUi({ open: id, quick: null, tray: false }); if (was) history.replaceState(snap(), ''); else history.pushState(snap(), ''); };
export const closeItem = () => { if (!ui.open) return; if ((history.state as H | null)?.open && history.length > 1) history.back(); else setUi({ open: null }); };

// ---- Focustimer, alleen op dit apparaat
export type Focus = { id: string; since: number };
let focus = load<Focus | null>('focus', null, v => !!v && typeof (v as Focus).id === 'string');
const fSubs = new Set<() => void>();
export const useFocus = () => useSyncExternalStore(f => { fSubs.add(f); return () => { fSubs.delete(f); }; }, () => focus);
const setFocus = (f: Focus | null) => { focus = f; try { localStorage.setItem('focus', JSON.stringify(f)); } catch { /* privémodus */ } fSubs.forEach(x => x()); };
export const stopFocus = () => { if (!focus) return; const { id, since } = focus; setFocus(null); const t = data.byId.get(id); if (t) setTask(id, { spent: t.spent + Math.floor((Date.now() - since) / 1000) }); };
export const startFocus = (id: string) => { stopFocus(); const t = data.byId.get(id); const begin = labels(data.settings)[1].k; if (t && stap(t.status, data.settings) === 0 && begin !== KLAAR) setTask(id, { status: begin }); setFocus({ id, since: Date.now() }); };
