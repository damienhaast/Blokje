import { useEffect, useMemo, useRef, useState } from 'react';
import { cap, duur, hm, kort, nowMin, today, DK } from './dates.ts';
import { parse } from './parse.ts';
import { isAfs, laatste, minuten, nextDate, stap, type Repeat, type Task } from './model.ts';
import { addTask, getUi, openItem, setUi, standaard, toast, useData, useUi } from './store.ts';
import { AfsMerk, I, Pie, plek, Seg, Sq, tint, verf } from './ui.tsx';
import { Thumb } from './motion.tsx';

export const repeatText = (r: Repeat) => r.unit === 'werkdag' ? 'elke werkdag' : r.days?.length ? `${r.n > 1 ? `om de ${r.n} weken` : 'elke'} ${r.days.map(d => DK[d]).join(', ')}`
  : r.n === 1 ? `elke ${r.unit}` : `elke ${r.n} ${{ dag: 'dagen', week: 'weken', maand: 'maanden', werkdag: '' }[r.unit]}`;

/** De herhaling in woorden, met het einde erbij. */
export const herhaalt = (t: Task) => { const tot = laatste(t); return repeatText(t.repeat!) + (!tot ? '' : nextDate(t.date!, t.repeat!) > tot ? ', laatste keer' : `, t/m ${kort(tot)}`); };

export const Quick = () => {
  const { quick: now } = useUi(), last = useRef<'nieuw' | 'zoek'>('nieuw'), quick = now ?? last.current; last.current = quick;
  const d = useData(), [q, setQ] = useState(''), [ix, setIx] = useState(0), [kies, setKies] = useState<'taak' | 'afspraak' | null>(null), dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (now) { setQ(''); setKies(null); setIx(0); dlg.current?.showModal(); } else dlg.current?.close(); }, [now]);
  const p = useMemo(() => parse(q, today(), nowMin(), [...d.projects, ...d.cats]), [q, d.projects, d.cats]);
  const hits = useMemo(() => {
    const w = q.toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) return [];
    const ok = (s: string) => w.every(x => s.toLowerCase().includes(x));
    return [...d.tasks.filter(t => ok(`${t.title} ${t.note} ${d.pr.get(t.project ?? '')?.name ?? ''}`)).map(t => ({ ...t, soort: 'taak' as const })), ...d.notes.filter(n => ok(`${n.title} ${n.note}`)).map(n => ({ ...n, soort: 'notitie' as const, status: -1, date: null }))]
      .sort((a, b) => Number(a.status === 4) - Number(b.status === 4) || b.created - a.created).slice(0, 7);
  }, [q, d]);
  const makeFirst = quick === 'nieuw', at = makeFirst ? 0 : hits.length, total = hits.length + (q.trim() ? 1 : 0), cur = Math.min(ix, Math.max(0, total - 1));
  const cat = d.cat.get(p.project ?? ''), project = cat ? null : p.project ?? getUi().project, area = cat?.id ?? d.pr.get(project ?? '')?.area ?? standaard();
  // Blokje raadt de soort uit de tekst; wat je zelf kiest gaat voor.
  const soort = kies ?? (p.afspraak ? 'afspraak' : 'taak'), afs = soort === 'afspraak';
  const create = () => {
    if (!p.title) return;
    const t = addTask({ title: p.title, date: p.date, start: p.start, dur: p.dur ?? 2, deadline: p.deadline, soort: afs ? 'afspraak' : null, repeat: p.repeat, project, area });
    setUi({ quick: null, ...(t.date && getUi().view === 'agenda' ? { anchor: t.date } : {}) });
    toast(t.date ? `${afs ? 'Afspraak' : 'Ingepland'}: ${kort(t.date)}${t.start != null ? ` ${hm(t.start)}` : ''}` : 'Staat bij Nog inplannen');
  };
  const run = (i: number) => { if (i === at) create(); else { const h = hits[makeFirst ? i - 1 : i]; if (h) { setUi({ quick: null }); openItem(h.id); } } };
  const chips = [p.date && cap(kort(p.date)) + (p.start != null ? ` ${hm(p.start)}` : ''), p.dur && duur(minuten({ dur: p.dur })), p.repeat && cap(repeatText(p.repeat)), p.deadline && `T/m ${kort(p.deadline)}`].filter(Boolean) as string[];
  const maak = q.trim() && <button key="maak" className={`opt ${cur === at ? 'cur' : ''}`} onClick={create} onPointerMove={() => setIx(at)}><span className="plus"><I n="plus" s={16} /></span><span className="el"><b>{p.title || 'Geef het nog een naam'}</b></span><span className="tag" style={tint({ project, area })}>{plek({ project, area }, d)}</span>{chips.map(c => <span key={c} className="tag">{c}</span>)}</button>;
  return <dialog ref={dlg} className="quick" aria-label="Nieuw blokje of zoeken" onClose={() => { if (getUi().quick) setUi({ quick: null }); }} onClick={e => { if (e.target === dlg.current) setUi({ quick: null }); }}>
    <div className="qi"><I n={makeFirst ? 'plus' : 'search'} s={20} /><input value={q} onChange={e => { setQ(e.target.value); setIx(0); }} aria-label={makeFirst ? 'Wat wil je doen?' : 'Zoeken'} placeholder={makeFirst ? 'Nieuw blokje' : 'Zoek in blokjes en notities'} enterKeyHint={makeFirst ? 'done' : 'search'}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); run(cur); } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setIx((cur + (e.key === 'ArrowDown' ? 1 : -1) + total) % Math.max(1, total)); } }} /><button className="ib" aria-label="Sluiten" onClick={() => setUi({ quick: null })}><I n="x" /></button></div>
    {q.trim() && makeFirst && <div className="qs"><Seg<'taak' | 'afspraak'> label="Soort" value={soort} options={[['taak', 'Taak'], ['afspraak', 'Afspraak']]} onChange={setKies} /></div>}
    {q.trim() && <div className="opts">{makeFirst && maak}{hits.map((h, i) => { const k = i + (makeFirst ? 1 : 0); return <button key={h.id} className={`opt ${cur === k ? 'cur' : ''}`} onPointerMove={() => setIx(k)} onClick={() => run(k)}>{h.soort === 'taak' && isAfs(d.byId.get(h.id)!) ? <AfsMerk t={d.byId.get(h.id)!} /> : h.soort === 'taak' ? <span className={verf(stap(h.status, d.settings)).replace('s', 't')}><Pie k={stap(h.status, d.settings)} s={17} /></span> : <I n="note" s={17} />}<span className="el">{h.title || 'Naamloos'}</span>{h.date && <span className="mut">{kort(h.date)}</span>}<Sq p={h} /></button>; })}{!makeFirst && maak}<Thumb sel=".cur" /></div>}
  </dialog>;
};
