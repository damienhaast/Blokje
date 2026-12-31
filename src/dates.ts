// Datums zijn overal 'JJJJ-MM-DD' in lokale tijd, tijden zijn minuten na middernacht.
export const DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
export const DK = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
export const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

const p2 = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const dt = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const today = () => iso(new Date());
export const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
export const addDays = (s: string, n: number) => { const d = dt(s); d.setDate(d.getDate() + n); return iso(d); };
export const addMonths = (s: string, n: number, dom?: number) => {
  const d = dt(s), want = dom ?? d.getDate();
  const t = new Date(d.getFullYear(), d.getMonth() + n, 1, 12);
  t.setDate(Math.min(want, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
  return iso(t);
};
export const diff = (a: string, b: string) => Math.round((dt(b).getTime() - dt(a).getTime()) / 864e5);
export const dow = (s: string) => dt(s).getDay();
export const monday = (s: string) => addDays(s, -((dow(s) + 6) % 7));
export const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));
export const weekNo = (s: string) => {
  const thu = addDays(monday(s), 3), y = thu.slice(0, 4);
  return 1 + Math.floor(diff(`${y}-01-01`, thu) / 7);
};
export const hm = (m: number) => `${p2(Math.floor(m / 60))}:${p2(m % 60)}`;
export const parseHm = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
export const dag = (s: string) => `${DAGEN[dow(s)]} ${dt(s).getDate()} ${MAANDEN[dt(s).getMonth()]}`;
export const kort = (s: string) => {
  const n = diff(today(), s);
  if (n === 0) return 'vandaag'; if (n === 1) return 'morgen'; if (n === -1) return 'gisteren';
  return `${DK[dow(s)]} ${dt(s).getDate()} ${MAANDEN[dt(s).getMonth()].slice(0, 3)}`;
};
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const duur = (min: number) => {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? (m ? `${h} u ${m} min` : `${h} uur`) : `${m} min`;
};
export const stamp = (date: string, min: number) => { const d = dt(date); d.setHours(0, min, 0, 0); return d.getTime(); };
