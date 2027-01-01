import { addDays, dow, dt, iso, monday, DAGEN, MAANDEN } from './dates.ts';
import type { Repeat } from './model.ts';

export type Parsed = { title: string; date: string | null; start: number | null; dur: number | null; deadline: string | null; repeat: Repeat | null; project: string | null; afspraak: boolean };
type P = { id: string; name: string };

const DAY = '(?:maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)';
const SHORT = '(?:maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag|ma|di|wo|do|vr|za|zo)';
const MON = '(?:januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december|jan|feb|mrt|apr|jun|jul|aug|sept|sep|okt|nov|dec)';
const NUM: Record<string, number> = { een: 1, één: 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, zeven: 7, acht: 8, negen: 9, tien: 10, elf: 11, twaalf: 12 };
const HR = '(\\d{1,2}|een|één|twee|drie|vier|vijf|zes|zeven|acht|negen|tien|elf|twaalf)';
const num = (s: string) => NUM[s] ?? Number(s.replace(',', '.'));
const dayIx = (s: string) => DAGEN.findIndex(d => d.startsWith(s));
const monIx = (s: string) => s === 'mrt' ? 2 : MAANDEN.findIndex(m => m.startsWith(s.slice(0, 3)));
const B = '(?<![\\p{L}\\d])', E = '(?![\\p{L}\\d])';
const re = (s: string) => new RegExp(B + '(?:' + s + ')' + E, 'iu');

const DATE = `vandaag|vanochtend|vanmiddag|vanavond|overmorgen|morgen(?:ochtend|middag|avond)?|volgende\\s+week(?:\\s+(?:op\\s+)?${DAY})?|(?:dit\\s+|het\\s+)?weekend|(?:aanstaande\\s+|komende\\s+|volgende\\s+)?${DAY}(?:ochtend|middag|avond)?|over\\s+(?:\\d+|een|twee|drie|vier|vijf|zes)\\s+(?:dag(?:en)?|we(?:ek|ken))|\\d{1,2}\\s+${MON}(?:\\s+20\\d\\d)?|\\d{1,2}[/-]\\d{1,2}(?:[/-]20\\d\\d)?`;

export const resolveDate = (raw: string, today: string): string | null => {
  const s = raw.toLowerCase().trim().replace(/\s+/g, ' ').replace(/(ochtend|middag|avond)$/, m => raw.toLowerCase().startsWith('van') ? m : '');
  const next = (ix: number) => addDays(today, ((ix - dow(today) + 6) % 7) + 1);
  if (/^van/.test(s)) return today;
  if (s === 'morgen') return addDays(today, 1);
  if (s === 'overmorgen') return addDays(today, 2);
  let m;
  if ((m = s.match(/^volgende week(?: op)?(?: (.+))?$/))) return addDays(monday(today), 7 + (m[1] ? (dayIx(m[1]) + 6) % 7 : 0));
  if (/weekend$/.test(s)) return dow(today) === 6 ? today : next(6);
  if ((m = s.match(/^over (\S+) (dag|week|weken)/))) return addDays(today, num(m[1]) * (m[2] === 'dag' ? 1 : 7));
  if ((m = s.match(/^(\d{1,2})(?: ([a-z]+)|[/-](\d{1,2}))(?:[ /-](20\d\d))?$/))) {
    const d = +m[1], mo = m[2] ? monIx(m[2]) : +m[3] - 1;
    let y = m[4] ? +m[4] : dt(today).getFullYear();
    let r = new Date(y, mo, d, 12);
    if (mo < 0 || r.getMonth() !== mo || r.getDate() !== d) return null;
    if (!m[4] && iso(r) < today) r = new Date(++y, mo, d, 12);
    return iso(r);
  }
  const w = s.split(' ').pop()!;
  return dayIx(w) >= 0 && w.length > 2 ? next(dayIx(w)) : null;
};

// Woorden die op een afspraak wijzen, en werkwoorden die er toch een taak van maken: 'overleg voorbereiden', 'tandarts bellen'.
const AFS = re('afspraak|overleg|meeting|vergadering|bespreking|gesprek|call|videocall|stand-?up|sollicitatie|interview|presentatie|workshop|tandarts|huisarts|dokter|kapper|fysio|ziekenhuis|borrel|verjaardag|feest(?:je)?|concert|etentje|bellen\\s+met|(?:lunch|lunchen|koffie|eten|diner|afspreken|bijpraten)\\s+(?:met|bij)|1[- ]op[- ]1|één[- ]op[- ]één');
const DOEN = re('voorbereiden|maken|plannen|inplannen|regelen|verzetten|afzeggen|mailen|uitwerken|schrijven|sturen|versturen|boeken|kopen|notulen|bellen(?!\\s+met)');
export function parse(text: string, today: string, now: number, projects: P[] = []): Parsed {
  let s = ` ${text} `;
  const out: Parsed = { title: '', date: null, start: null, dur: null, deadline: null, repeat: null, project: null, afspraak: false };
  const take = (pattern: string, fn: (m: RegExpMatchArray) => boolean | void) => {
    const m = s.match(re(pattern));
    if (!m || fn(m) === false) return false;
    s = s.slice(0, m.index!) + ' ' + s.slice(m.index! + m[0].length);
    return true;
  };
  let part = '';

  // #project, of een herkenbaar woord uit de projectnaam (dat blijft in de titel staan)
  const tag = s.match(/#([\p{L}\d-]+)/u);
  if (tag) {
    const p = projects.find(p => p.name.toLowerCase().replace(/\s+/g, '').includes(tag[1].toLowerCase()));
    if (p) { out.project = p.id; s = s.replace(tag[0], ' '); }
  } else {
    const words = new Set(s.toLowerCase().match(/[\p{L}\d]+/gu) ?? []);
    out.project = projects.find(p => (p.name.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).some(w => w.length > 3 && words.has(w)))?.id ?? null;
  }

  take(`(?:elke|iedere|elk)\\s+(?:(\\d+|twee|drie|vier)\\s+)?(dag(?:en)?|werkdag|we(?:ek|ken)|maand(?:en)?|ochtend|middag|avond|${SHORT}(?:(?:\\s*,\\s*|\\s+en\\s+)${SHORT})*)`, m => {
    const n = m[1] ? num(m[1]) : 1, u = m[2].toLowerCase();
    if (/^(ochtend|middag|avond)$/.test(u)) { part = u; out.repeat = { unit: 'dag', n: 1 }; }
    else if (u === 'werkdag') out.repeat = { unit: 'werkdag', n: 1 };
    else if (/^dag/.test(u)) out.repeat = { unit: 'dag', n };
    else if (/^wee?k/.test(u)) out.repeat = { unit: 'week', n };
    else if (/^maand(en)?$/.test(u)) out.repeat = { unit: 'maand', n };
    else out.repeat = { unit: 'week', n, days: u.split(/\s*,\s*|\s+en\s+/).map(dayIx) };
  });
  // Bij een herhaling is dit de laatste keer, anders gewoon de dag.
  if (out.repeat) take(`(?:tot\\s+en\\s+met|t/m|tot|uiterlijk|vóór|voor|laatste\\s+keer)\\s+(?:op\\s+)?(${DATE})`, m => { out.deadline = resolveDate(m[1], today); return !!out.deadline; });
  take(`(?:(?:uiterlijk|deadline|vóór|voor)\\s+)?(?:op\\s+)?(${DATE})`, m => {
    out.date = resolveDate(m[1], today);
    part = m[1].toLowerCase().match(/(ochtend|middag|avond)$/)?.[1] ?? part;
    return !!out.date;
  });
  if (!out.date) take(`op\\s+(ma|di|wo|do|vr|za|zo)`, m => { out.date = resolveDate(DAGEN[dayIx(m[1].toLowerCase())], today); });
  take(`'s\\s+(ochtends|middags|avonds)`, m => { part = m[1].slice(0, -1).toLowerCase(); });

  const clock = (h: number, m = 0, exact = false) => {
    if (h > 23 || m > 59) return null;
    if (!exact && h < 12 && (part === 'avond' || (part !== 'ochtend' && h < 7))) h += 12;
    return h * 60 + m;
  };
  const setDur = (min: number) => { out.dur = Math.max(1, Math.round(min)) / 30; };
  take('(\\d+)\\s*(?:min|minuten|minuutjes)', m => setDur(+m[1]))
    || take('anderhalf\\s+uur', () => setDur(90))
    || take('(?:een\\s+)?half\\s*uur(?:tje)?', () => setDur(30))
    || take('(?:een\\s+)?(?:kwartier(?:tje)?)', () => setDur(15))
    || take('(?:een\\s+)?uurtje', () => setDur(60))
    || take('(?:duurt|gedurende)\\s+(\\d+(?:[.,]\\d)?)\\s*(?:uur|u)', m => setDur(num(m[1]) * 60))
    || take('(\\d+(?:[.,]\\d)?)\\s*(?:uur|u)\\s+lang', m => setDur(num(m[1]) * 60));

  const T = '(\\d{1,2})(?:[:.u](\\d{2}))?';
  const isRange = (m: RegExpMatchArray) => !!(m[2] || m[4] || /van|uur|tot/i.test(m[0]));
  take(`(?:van\\s+|om\\s+)?${T}(?:\\s*uur)?\\s*(?:-|–|tot)\\s*${T}(?:\\s*uur)?`, m => {
    if (!isRange(m)) return false;
    const a = clock(+m[1], +(m[2] ?? 0), !!m[2]); let b = clock(+m[3], +(m[4] ?? 0), !!m[4]);
    if (a == null || b == null) return false;
    if (b <= a) b += 720;
    if (b <= a || b > 1440) return false;
    out.start = a; setDur(b - a);
  })
    || take('(?:om\\s+)?(\\d{1,2})[:u](\\d{2})(?:\\s*uur)?', m => (out.start = clock(+m[1], +m[2], true)) != null)
    || take('om\\s+(\\d{1,2})\\.(\\d{2})(?:\\s*uur)?', m => (out.start = clock(+m[1], +m[2], true)) != null)
    || take(`(?:om\\s+)?half\\s+${HR}`, m => { const h = num(m[1].toLowerCase()); return (out.start = clock(h === 1 ? 12 : h - 1, 30, h === 1)) != null; })
    || take(`(?:om\\s+)?kwart\\s+(over|voor)\\s+${HR}`, m => { const t = clock(num(m[2].toLowerCase())); if (t == null) return false; out.start = t + (m[1].toLowerCase() === 'over' ? 15 : -15); })
    || take(`(?:om\\s+)?${HR}\\s*uur`, m => (out.start = clock(num(m[1].toLowerCase()))) != null)
    || take(`om\\s+${HR}`, m => (out.start = clock(num(m[1].toLowerCase()))) != null);
  if (out.start != null && out.dur == null) take('(\\d+(?:[.,]\\d)?)\\s*(?:uur|u)', m => setDur(num(m[1]) * 60));
  if (out.start == null && part) out.start = { ochtend: 540, middag: 780, avond: 1140 }[part]!;

  if (out.repeat?.days && !out.date) out.date = addDays(today, Math.min(...out.repeat.days.map(d => (d - dow(today) + 7) % 7)));
  if (out.repeat?.unit === 'werkdag' && !out.date) out.date = [0, 6].includes(dow(today)) ? addDays(monday(today), 7) : today;
  if (!out.date && (out.start != null || out.repeat)) out.date = out.start != null && out.start < now && !out.repeat ? addDays(today, 1) : today;
  if (out.repeat?.unit === 'maand') out.repeat.dom = dt(out.date!).getDate();

  const t = s.replace(/\s+/g, ' ').trim().replace(/\s+(op|om|van|en)$/i, '').replace(/^(op|om)\s+/i, '');
  // Zonder moment is het nog iets om te regelen, dus een taak.
  out.afspraak = !!out.date && AFS.test(t) && !DOEN.test(t);
  out.title = t.charAt(0).toUpperCase() + t.slice(1);
  return out;
}
