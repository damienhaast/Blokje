import { useState } from 'react';
import { addDays, cap, dag, DK, dow, dt, monday, range, today, weekNo } from './dates.ts';
import { type Habit, hoort, inWeek, MOMENT, opMoment, reeks, sinds, telling } from './model.ts';
import { go, save, toast, useData, useUi } from './store.ts';
import { editRoutine, newRoutine } from './Project.tsx';
import { Head } from './pages.tsx';
import { Box, Empty, I, kleur, Sq } from './ui.tsx';

const flip = (h: Habit, day: string) => { const days = { ...h.days }; if (days[day]) delete days[day]; else days[day] = 1; save('habit', { ...h, days }); };
const plekVan = (h: Habit) => ({ project: null, area: h.area ?? undefined });
const verf = (h: Habit) => h.area ? kleur(plekVan(h))[0] : undefined;
const dagen = (h: Habit) => {
  const on = [...h.on ?? []].sort((a, b) => (a + 6) % 7 - (b + 6) % 7), k = on.join();
  return !on.length || on.length === 7 ? 'elke dag' : k === '1,2,3,4,5' ? 'elke werkdag' : k === '6,0' ? 'in het weekend' : on.map(x => DK[x]).join(', ');
};
/** De routines die je nu bekijkt. Zonder categorie horen ze overal bij. */
const useRoutines = () => { const d = useData(), { area } = useUi(); return d.habits.filter(h => !d.cat.has(area) || !d.cat.has(h.area ?? '') || h.area === area).sort(opMoment); };

/** Op de pagina Vandaag: alleen wat vandaag hoort. */
export const RoutinesVandaag = () => {
  const t0 = today(), alle = useRoutines(), list = alle.filter(h => !h.keer && hoort(h, t0)), af = list.filter(h => h.days[t0]).length;
  // Een weekdoel blijft staan tot het gehaald is.
  const week = alle.filter(h => h.keer && (h.days[t0] || inWeek(h, t0) < h.keer));
  if (!list.length && !week.length) return null;
  return <div className="card"><div className="row"><h2><button onClick={() => go('gewoontes')}>Routines</button></h2><div className="sp" />{list.length > 0 && <span className="mut num">{af} van {list.length}</span>}</div>
    {list.map(h => <div className={`hab ${h.days[t0] ? 'af' : ''}`} key={h.id}><Box c={verf(h)} on={!!h.days[t0]} label={h.name} onClick={() => flip(h, t0)} /><span className="el">{h.name}</span><div className="sp" />{!!h.moment && <small className="mut">{MOMENT[h.moment]}</small>}</div>)}
    {week.map(h => <div className={`hab ${h.days[t0] ? 'af' : ''}`} key={h.id}><Box c={verf(h)} on={!!h.days[t0]} label={`${h.name} vandaag gedaan`} onClick={() => flip(h, t0)} /><span className="el">{h.name}</span><div className="sp" /><small className="mut num">{inWeek(h, t0)} van {h.keer} deze week</small></div>)}</div>;
};

/** Een routine met een weekdoel: per week een vakje voor elke keer, en eronder de dag waarop. */
const WeekKaart = ({ h }: { h: Habit }) => {
  const t0 = today(), nu = monday(t0), [ma, setMa] = useState(nu), keer = h.keer!, dagen = range(ma, 7), n = inWeek(h, ma), rij = reeks(h), van = monday(sinds(h));
  const weken = Array.from({ length: 8 }, (_, i) => addDays(nu, (i - 7) * 7)), gehaald = weken.filter(w => inWeek(h, w) >= keer).length, geteld = weken.filter(w => w >= van && (w < nu || inWeek(h, w) >= keer)).length;
  // Een leeg vakje zet vandaag erbij, een vol vakje haalt de laatste keer weg.
  const streep = (vol: boolean) => {
    if (vol) return flip(h, dagen.filter(d => h.days[d]).at(-1)!);
    if (ma !== nu || h.days[t0]) return toast(ma !== nu ? 'Kies hieronder op welke dag' : 'Vandaag staat er al. Kies hieronder een andere dag.');
    flip(h, t0);
  };
  return <div className="card hb"><div className="row"><button className="tn" onClick={() => editRoutine(h)}><span className="el">{h.name || 'Naamloos'}</span><small className="mut">{h.area && <Sq p={plekVan(h)} />}{keer}× per week{rij > 1 && `, ${rij} weken op rij`}</small></button>
    <button className="ib" aria-label={`${h.name} aanpassen`} title="Aanpassen" onClick={() => editRoutine(h)}><I n="pen" s={17} /></button></div>
    <div className="streep">{Array.from({ length: Math.max(keer, n) }, (_, i) => <Box key={i} c={verf(h)} on={i < n} label={`${h.name}, keer ${i + 1} van ${keer}`} onClick={() => streep(i < n)} />)}<span className="num">{n >= keer ? 'Gehaald' : `Nog ${keer - n}×`} <span className="mut">{ma === nu ? 'deze week' : `week ${weekNo(ma)}`}</span></span></div>
    <div className="hw">{dagen.map(x => <button key={x} disabled={x > t0} aria-pressed={!!h.days[x]} aria-label={dag(x)} className={h.days[x] ? 'on' : ''} onClick={() => flip(h, x)}>{DK[dow(x)]}<b>{dt(x).getDate()}</b></button>)}</div>
    <div className="weken">{weken.map(w => { const k = inWeek(h, w); return <button key={w} aria-pressed={w === ma} aria-label={`Week ${weekNo(w)}, ${k} van ${keer}`} title={`Week ${weekNo(w)}: ${k} van ${keer}`} className={`${w === ma ? 'gekozen' : ''} ${w < van ? 'vrij' : ''}`} onClick={() => setMa(w)}><i style={{ height: `${Math.min(1, k / keer) * 100}%` }} /></button>; })}<span className="mut num">{geteld ? `${gehaald} van ${geteld} ${geteld === 1 ? 'week' : 'weken'} gehaald` : 'Eerste week'}</span></div></div>;
};

const Kaart = ({ h }: { h: Habit }) => {
  const t0 = today(), van = sinds(h), week = range(addDays(t0, -6), 7), maand = range(addDays(t0, -29), 30), rij = reeks(h), n = telling(h, maand[0], t0), nu = hoort(h, t0);
  return <div className="card hb"><div className="row">{nu && <Box c={verf(h)} on={!!h.days[t0]} label={`${h.name} vandaag`} onClick={() => flip(h, t0)} />}
    <button className="tn" onClick={() => editRoutine(h)}><span className="el">{h.name || 'Naamloos'}</span><small className="mut">{h.area && <Sq p={plekVan(h)} />}{cap(dagen(h))}{rij > 1 && `, ${rij} keer op rij`}</small></button>
    <button className="ib" aria-label={`${h.name} aanpassen`} title="Aanpassen" onClick={() => editRoutine(h)}><I n="pen" s={17} /></button></div>
    <div className="hw">{week.map(x => <button key={x} aria-pressed={!!h.days[x]} aria-label={dag(x)} className={`${h.days[x] ? 'on' : ''} ${hoort(h, x) ? '' : 'vrij'}`} onClick={() => flip(h, x)}>{DK[dow(x)]}<b>{dt(x).getDate()}</b></button>)}</div>
    <div className="ticks" role="img" aria-label={`${n.gedaan} van ${n.totaal} keer in de laatste 30 dagen`}>{maand.map(x => <i key={x} className={h.days[x] ? 'on' : x < van || !hoort(h, x) ? 'vrij' : ''} />)}<span className="mut num">{n.gedaan} van {n.totaal}</span></div></div>;
};

export const Routines = () => {
  const list = useRoutines(), t0 = today(), week = list.filter(h => h.keer), rond = week.filter(h => inWeek(h, t0) >= h.keer!).length, nu = list.filter(h => !h.keer && hoort(h, t0)), af = nu.filter(h => h.days[t0]).length;
  const groepen = [...[1, 2, 3, 0].map(m => [MOMENT[m], nu.filter(h => (h.moment ?? 0) === m)] as const), ['Deze week', week] as const, ['Niet vandaag', list.filter(h => !hoort(h, t0))] as const].filter(g => g[1].length);
  return <section className="page"><Head title="Routines" sub={!nu.length ? week.length ? rond === week.length ? 'Je week is gehaald.' : `${rond} van ${week.length} gehaald deze week.` : undefined : af === nu.length ? 'Alles is klaar voor vandaag.' : `${af} van ${nu.length} klaar vandaag.`}><button className="btn k" onClick={newRoutine}><I n="plus" s={16} />Nieuwe routine</button></Head>
    {!list.length && <Empty title="Nog geen routines">Kies vaste dagen, of een aantal keer per week, zoals 2× hardlopen.</Empty>}
    {groepen.map(([naam, hs]) => <div key={naam} className="group"><h2>{naam}</h2>{hs.map(h => h.keer ? <WeekKaart key={h.id} h={h} /> : <Kaart key={h.id} h={h} />)}</div>)}</section>;
};
