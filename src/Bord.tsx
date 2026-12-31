import { useRef, useState } from 'react';
import { addDays, diff, hm, kort, today } from './dates.ts';
import { isLate, KLAAR, type Task } from './model.ts';
import { startDrag } from './drag.ts';
import { carry, useLeaving } from './motion.tsx';
import { addTask, openItem, setTask, toast, useData } from './store.ts';
import { Box, Dur, I, kleur, Sq, tint } from './ui.tsx';

export type Kolom = { id: string; head: React.ReactNode; name: string; tasks: Task[]; patch: ((t: Task) => Partial<Task>) | null; nieuw: Partial<Task> | null };
export const naarVandaag = (t: Task): Partial<Task> => ({ date: today(), end: t.end && t.date ? addDays(today(), diff(t.date, t.end)) : null, ...(t.status === KLAAR ? { status: 0 } : {}) });

const Kaart = ({ t: was, out, fresh, weg, onDown, toggle }: { t: Task; out?: boolean; fresh?: boolean; weg: boolean; onDown: (e: React.PointerEvent, t: Task) => void; toggle: (t: Task) => void }) => {
  const d = useData(), t = d.byId.get(was.id) ?? was, late = isLate(t), checks = t.checks.filter(c => c.d).length;
  return <div data-id={t.id} inert={out} className={`kaart ${t.status === KLAAR ? 'af' : ''} ${out ? 'rij-uit' : fresh ? 'rij-in' : ''} ${weg ? 'weg' : ''}`} onPointerDown={e => { if (!(e.target as HTMLElement).closest('.bx')) onDown(e, t); }}>
    <div className="row"><button className="tn" onClick={() => openItem(t.id)}><span className="el">{t.title || 'Naamloos'}</span></button><Box c={kleur(t.project)[0]} on={t.status === KLAAR} label={`${t.title || 'Naamloos'} klaar`} onClick={() => toggle(t)} /></div>
    <small className="mut"><Sq p={t.project} /><span className="el">{d.pr.get(t.project ?? '')?.name ?? (t.area === 'werk' ? 'Werk' : 'Privé')}</span></small>
    <div className="kv"><span className={`num ${late ? 'late' : 'mut'}`}>{t.end ? `t/m ${kort(t.end)}` : t.date ? `${kort(t.date)}${t.start != null ? ` ${hm(t.start)}` : ''}` : 'Nog inplannen'}</span>{t.checks.length > 0 && <span className="mut num"><I n="task" s={13} />{checks}/{t.checks.length}</span>}<div className="sp" /><Dur t={t} /></div></div>;
};
const Lijn = ({ k, over, bezig, ...p }: { k: Kolom; over: boolean; bezig: string | null; onDown: (e: React.PointerEvent, t: Task) => void; toggle: (t: Task) => void }) => {
  const [more, setMore] = useState(false), show = more ? k.tasks : k.tasks.slice(0, 30), items = useLeaving(show, t => t.id, 560);
  return <section className={`kolom ${over ? 'mag' : ''} ${bezig && !k.patch ? 'nee' : ''}`} data-kolom={k.id} aria-label={k.name}><header>{k.head}<span className="mut num" key={k.tasks.length}>{k.tasks.length}</span><div className="sp" />{k.nieuw && <button className="ib" aria-label={`Nieuw in ${k.name}`} title="Nieuw blokje" onClick={() => openItem(addTask(k.nieuw!).id)}><I n="plus" s={17} /></button>}</header>
    <div className="klijst">{items.map(i => <Kaart key={i.k} t={i.x} out={i.out} fresh={i.fresh} weg={bezig === i.k} {...p} />)}{!k.tasks.length && <p className="kleeg mut">Leeg</p>}{show.length < k.tasks.length && <button className="btn sm" onClick={() => setMore(true)}>Toon alle {k.tasks.length}</button>}</div></section>;
};
/** Taken in kolommen naast elkaar. Sleep een kaart naar een andere kolom om hem te veranderen. */
export const Bord = ({ kolommen, toggle }: { kolommen: Kolom[]; toggle: (t: Task) => void }) => {
  const box = useRef<HTMLDivElement>(null), [over, setOver] = useState<string | null>(null), [bezig, setBezig] = useState<string | null>(null);
  const down = (e: React.PointerEvent, t: Task) => {
    const x0 = e.clientX, y0 = e.clientY, from = (e.target as HTMLElement).closest<HTMLElement>('[data-kolom]')!.dataset.kolom!;
    let card: ReturnType<typeof carry> | null = null, to: Kolom | undefined;
    startDrag(e, {
      onStart: () => { card = carry(t.title || 'Naamloos', tint(t.project) as Record<string, string>, x0, y0); setBezig(t.id); },
      onMove: (x, y) => {
        const b = box.current!, r = b.getBoundingClientRect(); if (x < r.left + 50) b.scrollLeft -= 12; else if (x > r.right - 50) b.scrollLeft += 12;
        const id = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-kolom]')?.dataset.kolom; to = kolommen.find(k => k.id === id && k.patch && k.id !== from);
        setOver(to?.id ?? null); card?.move(x, y, to?.name ?? '');
      },
      onEnd: ok => {
        setOver(null); setBezig(null);
        if (ok && to?.patch) { const p = to.patch(t), old = Object.fromEntries(Object.keys(p).map(k => [k, t[k as keyof Task]])) as Partial<Task>; setTask(t.id, p); toast(`Naar ${to.name}`, () => setTask(t.id, old)); }
        requestAnimationFrame(() => card?.drop(document.querySelector(`.kaart:not(.rij-uit)[data-id="${CSS.escape(t.id)}"]`)));
      }, onClick: () => openItem(t.id),
    });
  };
  return <div className="bord" ref={box}>{kolommen.map(k => <Lijn key={k.id} k={k} over={over === k.id} bezig={bezig} onDown={down} toggle={toggle} />)}</div>;
};
