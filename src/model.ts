import { addDays, addMonths, diff, dow, iso, monday, today, nowMin, stamp } from './dates.ts';

/** Het id van een categorie. 'werk' en 'prive' zijn er altijd vanaf het begin. */
export type Area = string;
export type Category = { id: string; name: string; color: number; order: number };
export const CATS: Category[] = [{ id: 'werk', name: 'Werk', color: 3, order: -2 }, { id: 'prive', name: 'Privé', color: 4, order: -1 }];
export type Repeat = { unit: 'dag' | 'werkdag' | 'week' | 'maand'; n: number; days?: number[]; dom?: number };
export type Check = { id: string; t: string; d: boolean };
/** Een project heeft geen eigen kleur: het neemt die van zijn categorie over. */
export type Project = { id: string; name: string; area: Area; order: number };
export type Task = {
  id: string; title: string; project: string | null; area: Area; status: number;
  date: string | null; start: number | null; dur: number; end: string | null;
  /** De laatste keer van een herhaling. Bij iets zonder herhaling kan hier nog een deadline van vroeger staan. */
  deadline: string | null;
  repeat: Repeat | null; note: string; checks: Check[]; spent: number; doneAt: number | null; created: number;
  /** Een afspraak is op een vast moment en gaat vanzelf voorbij; een taak vink je af. Zonder soort is het een taak. */
  soort?: 'afspraak' | null; waar?: string; met?: string;
};
export type Note = { id: string; title: string; project: string | null; note: string; checks: Check[]; created: number };
/** Een routine. `days` is wat je afvinkte, `on` op welke weekdagen hij hoort (leeg is elke dag), `moment` een plek in MOMENT. */
export type Habit = { id: string; name: string; days: Record<string, 1>; order: number; on?: number[] | null; /** Zo vaak per week, op een dag naar keuze. Dan telt `on` niet. */ keer?: number | null; moment?: number; area?: Area | null };
export const MOMENT = ['Hele dag', 'Ochtend', 'Middag', 'Avond'];
export type Settings = { id: 'settings'; dayStart: number; dayEnd: number; /** Minuten vooraf, voor alles met een tijd. */ remind?: number; /** Je eigen labels, op volgorde. Zonder deze lijst gelden de gewone. */ labels?: Label[] };
/** Een stap van een taak. `k` staat als status in de taak; een lege naam is de gewone naam. */
export type Label = { k: number; naam: string };
export const VOORAF = 10;

export const STATUS = ['Te doen', 'Bezig', 'Nakijken', 'Testen', 'Klaar'];
export const KLAAR = 4;
// [vol, zacht, tekst]
export const KLEUR = [
  ['#12a594', '#d2f2ec', '#0b5f55'], ['#d6409f', '#fde0f0', '#8f1f66'], ['#e09a00', '#fdecbc', '#7a4f00'], ['#3e63dd', '#dde6ff', '#2541a3'],
  ['#7c4ddb', '#e9dffd', '#55299f'], ['#e5533d', '#ffe1da', '#99290f'], ['#3f9142', '#daf1db', '#22602a'], ['#7b808a', '#e8e9ec', '#44474e'],
] as const;
export const GRIJS = 7;
/** De eerste kleur die nog geen categorie heeft. */
export const vrijeKleur = (cats: Category[]) => [0, 1, 2, 3, 4, 5, 6].find(c => !cats.some(x => x.color === c)) ?? cats.length % 7;

/** Duur in minuten. `dur` telt in halve uren en mag een breuk zijn. */
export const minuten = (t: Pick<Task, 'dur'>) => Math.max(1, Math.round(t.dur * 30));

// ---- Routines
export const hoort = (h: Habit, day: string) => !!h.keer || !h.on?.length || h.on.includes(dow(day));
/** De eerste dag die meetelt: toen je hem maakte, of eerder als je terug hebt afgevinkt. */
export const sinds = (h: Habit) => { const gemaakt = h.order > 1e12 ? iso(new Date(h.order)) : today(); return Object.keys(h.days).reduce((a, b) => a < b ? a : b, gemaakt); };
/** Hoe vaak gedaan in de week van deze dag. */
export const inWeek = (h: Habit, day: string) => { const ma = monday(day); let n = 0; for (let i = 0; i < 7; i++) if (h.days[addDays(ma, i)]) n++; return n; };
/** Hoe vaak op rij, alleen geteld op dagen dat hij hoort. Vandaag mag nog open staan. */
export const reeks = (h: Habit, t0 = today()) => {
  const van = sinds(h); let n = 0;
  // Met een weekdoel telt de reeks in weken. Deze week mag nog open staan.
  if (h.keer) { const ma = monday(t0); for (let w = inWeek(h, ma) >= h.keer ? ma : addDays(ma, -7); w >= monday(van) && inWeek(h, w) >= h.keer; w = addDays(w, -7)) n++; return n; }
  for (let d = h.days[t0] ? t0 : addDays(t0, -1); d >= van; d = addDays(d, -1)) if (hoort(h, d)) { if (!h.days[d]) break; n++; }
  return n;
};
/** Gedaan en gepland binnen [from, to]. Een extra keer op een vrije dag telt niet mee. */
export const telling = (h: Habit, from: string, to: string) => {
  const van = sinds(h); let gedaan = 0, totaal = 0;
  if (h.keer) { for (let w = monday(from > van ? from : van); w <= to; w = addDays(w, 7)) { totaal += h.keer; gedaan += Math.min(h.keer, inWeek(h, w)); } return { gedaan, totaal }; }
  for (let d = from > van ? from : van; d <= to; d = addDays(d, 1)) if (hoort(h, d)) { totaal++; if (h.days[d]) gedaan++; }
  return { gedaan, totaal };
};
/** Ochtend eerst, wat de hele dag mag als laatste. */
export const opMoment = (a: Habit, b: Habit) => (a.moment || 9) - (b.moment || 9) || a.order - b.order;

export const uid = () => crypto.randomUUID();
export const newTask = (o: Partial<Task> = {}): Task => ({
  id: uid(), title: '', project: null, area: 'prive', status: 0, date: null, start: null, dur: 2, end: null, deadline: null,
  repeat: null, note: '', checks: [], spent: 0, doneAt: null, created: Date.now(), ...o,
});

export const nextDate = (d: string, r: Repeat): string => {
  if (r.unit === 'dag') return addDays(d, r.n);
  if (r.unit === 'werkdag') { let x = addDays(d, 1); while ([0, 6].includes(dow(x))) x = addDays(x, 1); return x; }
  if (r.unit === 'maand') return addMonths(d, r.n, r.dom);
  if (!r.days?.length) return addDays(d, 7 * r.n);
  for (let i = 1; i <= 7; i++) {
    const x = addDays(d, i);
    if (r.days.includes(dow(x))) {
      const wrapped = (dow(x) + 6) % 7 <= (dow(d) + 6) % 7;
      return wrapped ? addDays(x, 7 * (r.n - 1)) : x;
    }
  }
  return addDays(d, 7 * r.n);
};

/** Tot en met wanneer dit herhaalt, of null als er geen einde is. */
export const laatste = (t: Task) => t.repeat && t.date && t.deadline && t.deadline >= t.date ? t.deadline : null;

/** Toekomstige herhalingen van een open taak binnen [from, to], zonder de taak zelf. */
export const occurrences = (t: Task, from: string, to: string): string[] => {
  if (!t.repeat || !t.date || t.status === KLAAR) return [];
  const out: string[] = [], tot = laatste(t); if (tot && tot < to) to = tot;
  let d = nextDate(t.date, t.repeat);
  for (let i = 0; d <= to && i < 800; i++) { if (d >= from) out.push(d); d = nextDate(d, t.repeat); }
  return out;
};

/** De volgende taak uit een reeks. Vast id, zodat twee apparaten niet allebei een kopie maken. */
export const successor = (t: Task): Task | null => {
  if (!t.repeat || !t.date) return null;
  let d = nextDate(t.date, t.repeat);
  while (d < today()) d = nextDate(d, t.repeat);
  const tot = laatste(t); if (tot && d > tot) return null;
  const shift = diff(t.date, d);
  return {
    ...t, id: `${t.id.split('@')[0]}@${d}`, date: d, end: t.end && addDays(t.end, shift), deadline: tot,
    status: 0, spent: 0, doneAt: null, checks: t.checks.map(c => ({ ...c, d: false })), created: Date.now(),
  };
};

export const progress = (t: Task) => t.status === KLAAR ? 1 : t.checks.length ? t.checks.filter(c => c.d).length / t.checks.length : Math.min(1, t.spent / (t.dur * 1800));
export const isAfs = (t: Pick<Task, 'soort'>) => t.soort === 'afspraak';
/** Is dit moment voorbij? Zonder tijd pas na de laatste dag. */
export const geweest = (t: Task, now = Date.now()) => !!t.date && (t.start != null ? stamp(t.date, t.start + minuten(t)) : stamp(addDays(t.end ?? t.date, 1), 0)) <= now;
/** De status in woorden. */
/** Alle labels. Te doen staat altijd vooraan en Klaar achteraan, want afvinken hangt daarvan af. */
export const labels = (s: Settings): Label[] => {
  const l = s.labels ?? STATUS.map((_, k) => ({ k, naam: '' })), vast = (k: number) => l.find(x => x.k === k) ?? { k, naam: '' };
  return [vast(0), ...l.filter(x => x.k !== 0 && x.k !== KLAAR), vast(KLAAR)];
};
/** Een label dat niet meer bestaat telt als Te doen. */
export const stap = (k: number, s: Settings) => labels(s).some(x => x.k === k) ? k : 0;
export const labelNaam = (k: number, s: Settings) => { const e = stap(k, s); return labels(s).find(x => x.k === e)!.naam || STATUS[e] || 'Naamloos'; };
export const staat = (t: Task, s: Settings) => !isAfs(t) ? labelNaam(t.status, s) : t.status === KLAAR ? 'Geweest' : 'Afspraak';
export const isLate = (t: Task) => !isAfs(t) && !!t.date && t.status !== KLAAR && (t.end ?? t.date) < today();
export const remindAt = (t: Task, s: Settings) => !t.date || t.start == null || t.status === KLAAR ? null : stamp(t.date, t.start - (s.remind ?? VOORAF));

/** Eerste vrije plek binnen de dagtijden. Werk komt niet in het weekend. */
export const freeSlot = (tasks: Task[], t: Task, area: Area, s: Settings): { date: string; start: number } | null => {
  const need = minuten(t);
  for (let i = 0; i < 28; i++) {
    const date = addDays(today(), i);
    if (area === 'werk' && [0, 6].includes(dow(date))) continue;
    const busy = tasks.filter(x => x.id !== t.id && x.start != null && (x.date === date || occurrences(x, date, date).length));
    const first = i ? s.dayStart : Math.max(s.dayStart, Math.ceil(nowMin() / 30) * 30);
    for (let m = first; m + need <= s.dayEnd; m += 30)
      if (busy.every(b => b.start! + minuten(b) <= m || b.start! >= m + need)) return { date, start: m };
  }
  return null;
};
