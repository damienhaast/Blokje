import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/parse.ts';
import { geweest, inWeek, isLate, nextDate, occurrences, newTask, reeks, remindAt, successor, telling, labelNaam, labels } from '../src/model.ts';
import { weekNo, monday, addMonths } from '../src/dates.ts';

const D = '2027-01-12'; // dinsdag
const ps = [{ id: 'h', name: 'Merkgids Halte' }, { id: 'n', name: 'Website Noordzij' }];
const cases: [string, object][] = [
  ['Morgen 10 uur bellen met Halte', { title: 'Bellen met Halte', date: '2027-01-13', start: 600, project: 'h' }],
  ['factuur sturen voor vrijdag', { title: 'Factuur sturen', deadline: null, date: '2027-01-15' }],
  ['hardlopen elke ma en do om 18:00', { title: 'Hardlopen', date: '2027-01-14', start: 1080, repeat: { unit: 'week', n: 1, days: [1, 4] } }],
  ['overleg vrijdag 10 tot 12', { title: 'Overleg', date: '2027-01-15', start: 600, dur: 4 }],
  ['overleg 13:00-14:30', { title: 'Overleg', date: D, start: 780, dur: 3 }],
  ['eten bij ma zondag 17:00', { title: 'Eten bij ma', date: '2027-01-17', start: 1020 }],
  ['tandarts 3 februari half 3', { title: 'Tandarts', date: '2027-02-03', start: 870 }],
  ['sporten vanavond', { title: 'Sporten', date: D, start: 1140 }],
  ['morgenavond 8 uur film', { title: 'Film', date: '2027-01-13', start: 1200 }],
  ['huur betalen elke maand', { title: 'Huur betalen', date: D, repeat: { unit: 'maand', n: 1, dom: 12 } }],
  ['lezen 45 min', { title: 'Lezen', dur: 1.5, date: null, start: null }],
  ['schrijven om 9 uur 2 uur', { title: 'Schrijven', start: 540, dur: 4, date: '2027-01-13' }],
  ['cadeau kopen volgende week dinsdag', { title: 'Cadeau kopen', date: '2027-01-19' }],
  ['btw #noordzij', { title: 'Btw', project: 'n' }],
  ['5 eieren kopen', { title: '5 eieren kopen', date: null, start: null, dur: null }],
  ['Boek van 12 hoofdstukken', { title: 'Boek van 12 hoofdstukken', date: null, start: null }],
  ['apk 31/2', { title: 'Apk 31/2', date: null }],
  ['ideeën voor de badkamer', { title: 'Ideeën voor de badkamer', date: null, deadline: null }],
  ['hardlopen elke ma en do tot 5 februari', { title: 'Hardlopen', deadline: '2027-02-05', date: '2027-01-14' }],
  ['pillen elke dag 9:00 t/m vrijdag', { title: 'Pillen', deadline: '2027-01-15', start: 540 }],
  ['maandag', { title: '', date: '2027-01-18' }],
];
for (const [t, want] of cases) test(t, () => {
  const got = parse(t, D, 630, ps) as Record<string, unknown>;
  for (const [k, v] of Object.entries(want)) assert.deepEqual(got[k], v, `${k}: ${JSON.stringify(got)}`);
});
test('herhaling', () => {
  assert.equal(nextDate('2027-01-14', { unit: 'week', n: 2, days: [1, 4] }), '2027-01-25');
  assert.equal(nextDate('2027-01-31', { unit: 'maand', n: 1, dom: 31 }), '2027-02-28');
  assert.equal(nextDate('2027-02-28', { unit: 'maand', n: 1, dom: 31 }), '2027-03-31');
  assert.equal(nextDate('2027-01-15', { unit: 'werkdag', n: 1 }), '2027-01-18');
  const t = newTask({ id: 'x', date: '2099-01-01', repeat: { unit: 'dag', n: 1 } });
  assert.deepEqual(occurrences(t, '2099-01-01', '2099-01-03'), ['2099-01-02', '2099-01-03']);
  assert.equal(successor(successor(t)!)!.id, 'x@2099-01-03');
});
test('weken', () => {
  assert.equal(weekNo(D), 2); assert.equal(weekNo('2027-01-01'), 53); assert.equal(monday(D), '2027-01-11');
  assert.equal(addMonths('2027-12-31', 2), '2028-02-29');
});

const ma = (days: string[], on?: number[]) => ({ id: 'r', name: 'R', order: 0, on, days: Object.fromEntries(days.map(d => [d, 1 as const])) });
test('reeks slaat vrije dagen over', () => {
  // ma, wo en vr; vandaag is dinsdag 12 januari
  assert.equal(reeks(ma(['2027-01-06', '2027-01-08', '2027-01-11'], [1, 3, 5]), D), 3);
  assert.equal(reeks(ma(['2027-01-06', '2027-01-11'], [1, 3, 5]), D), 1);
  assert.equal(reeks(ma(['2027-01-10', '2027-01-11']), D), 2);
  assert.equal(reeks(ma([]), D), 0);
});
test('telling telt alleen geplande dagen', () => {
  assert.deepEqual(telling(ma(['2027-01-04', '2027-01-05', '2027-01-08'], [1, 3, 5]), '2027-01-04', '2027-01-10'), { gedaan: 2, totaal: 3 });
});

for (const [t, want] of [
  ['overleg vrijdag 10 tot 12', true], ['tandarts 3 februari half 3', true], ['morgen 10 uur bellen met Halte', true], ['lunch met Sam morgen', true], ['standup elke werkdag 9:00', true],
  ['overleg voorbereiden morgen', false], ['morgen tandarts bellen', false], ['afspraak maken met de kapper vrijdag', false], ['tandarts', false], ['hardlopen morgen 18:00', false], ['callcenter mailen morgen', false],
] as const) test(`afspraak? ${t}`, () => assert.equal(parse(t, D, 630).afspraak, want));
test('een afspraak gaat voorbij en blijft niet liggen', () => {
  const t = newTask({ soort: 'afspraak', date: '2027-01-12', start: 600, dur: 2 }), om = (h: number, m = 0) => new Date(2027, 0, 12, h, m).getTime();
  assert.equal(geweest(t, om(10, 59)), false); assert.equal(geweest(t, om(11)), true);
  assert.equal(geweest({ ...t, start: null }, om(23)), false);
  const oud = newTask({ date: '2020-01-01' });
  assert.equal(isLate(oud), true); assert.equal(isLate({ ...oud, soort: 'afspraak' }), false);
});
test('herinnering volgt de instelling', () => {
  const t = newTask({ date: D, start: 600 }), s = { id: 'settings' as const, dayStart: 540, dayEnd: 1020 }, om = (h: number, m: number) => new Date(2027, 0, 12, h, m).getTime();
  assert.equal(remindAt(t, s), om(9, 50)); assert.equal(remindAt(t, { ...s, remind: 60 }), om(9, 0)); assert.equal(remindAt(t, { ...s, remind: 0 }), om(10, 0));
  assert.equal(remindAt({ ...t, start: null }, s), null);
});
test('weekdoel telt per week, op welke dag dan ook', () => {
  // D is dinsdag 12 januari; de week begint op de 11e
  const h = { ...ma(['2026-12-30', '2027-01-04', '2027-01-09', '2027-01-10', '2027-01-11']), keer: 2 };
  assert.equal(inWeek(h, D), 1); assert.equal(inWeek(h, '2027-01-10'), 3);
  assert.equal(reeks(h, D), 1);
  assert.equal(reeks({ ...h, days: { ...h.days, [D]: 1 as const } }, D), 2);
  assert.deepEqual(telling(h, '2027-01-04', '2027-01-10'), { gedaan: 2, totaal: 2 });
  assert.deepEqual(telling(h, '2027-01-11', D), { gedaan: 1, totaal: 2 });
});

test('een herhaling stopt na de laatste keer', () => {
  const t = newTask({ id: 'x', date: '2099-01-01', repeat: { unit: 'dag', n: 1 }, deadline: '2099-01-03' });
  assert.deepEqual(occurrences(t, '2099-01-01', '2099-01-09'), ['2099-01-02', '2099-01-03']);
  const b = successor(t)!, c = successor(b)!;
  assert.equal(b.deadline, '2099-01-03'); assert.equal(c.date, '2099-01-03'); assert.equal(successor(c), null);
});

test('labels: eigen namen, toevoegen en een verwijderd label telt als te doen', () => {
  const basis = { id: 'settings' as const, dayStart: 540, dayEnd: 1020 };
  assert.deepEqual(labels(basis).map(x => x.k), [0, 1, 2, 3, 4]);
  const s = { ...basis, labels: [{ k: 4, naam: 'Af' }, { k: 1, naam: '' }, { k: 5, naam: 'Wacht' }] };
  assert.deepEqual(labels(s).map(x => x.k), [0, 1, 5, 4]);
  assert.deepEqual([0, 1, 4, 5, 2].map(k => labelNaam(k, s)), ['Te doen', 'Bezig', 'Af', 'Wacht', 'Te doen']);
});
