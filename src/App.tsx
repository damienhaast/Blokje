import { useEffect, useState } from 'react';
import { KLAAR } from './model.ts';
import { closeItem, getUi, go, openItem, setUi, stopFocus, useData, useUi, type View } from './store.ts';
import { today } from './dates.ts';
import { Agenda, dragIn, step, useSmall } from './Agenda.tsx';
import { Detail, klok, planIn, useElapsed } from './Detail.tsx';
import { Quick } from './Quick.tsx';
import { Gewoontes, Instellingen, Meer, newProject, Notities, Taken, Terugblik, Vandaag } from './pages.tsx';
import { useDrag } from './drag.ts';
import { useSync } from './sync.ts';
import { Dur, I, Logo, Sq, tint, type IconName } from './ui.tsx';

const NAV: [View, IconName, string][] = [['vandaag', 'sun', 'Vandaag'], ['agenda', 'cal', 'Agenda'], ['taken', 'task', 'Taken'], ['notities', 'note', 'Notities']];
const PAGE = { agenda: Agenda, vandaag: Vandaag, taken: Taken, notities: Notities, gewoontes: Gewoontes, terugblik: Terugblik, instellingen: Instellingen };

const useTray = () => { const d = useData(), { area } = useUi(); return d.tasks.filter(t => !t.date && t.status !== KLAAR && (area === 'alles' || t.area === area)).sort((a, b) => (a.deadline ?? 'z') < (b.deadline ?? 'z') ? -1 : a.deadline === b.deadline ? b.created - a.created : 1); };
const FocusPill = () => { const el = useElapsed(), d = useData(), t = el && d.byId.get(el.id); return t && el ? <div className="fp"><button onClick={() => openItem(t.id)}><b className="num">{klok(t.spent + el.sec)}</b><span className="el">{t.title || 'Naamloos'}</span></button><button className="ib" aria-label="Pauze" onClick={stopFocus}><I n="pause" s={16} /></button></div> : null; };

const Side = () => {
  const d = useData(), { view, project } = useUi(), tray = useTray(), s = useSync(), open = d.tasks.filter(t => t.status !== KLAAR);
  const nv = (v: View, i: IconName, l: string, n?: number) => <button key={v} className={`nv ${view === v && !project ? 'on' : ''}`} aria-current={view === v && !project ? 'page' : undefined} onClick={() => go(v)}><I n={i} s={17} />{l}{!!n && <em>{n}</em>}</button>;
  return <nav className="side" aria-label="Menu">
    <div className="brand"><Logo />Blokje<div className="sp" /><button className="ib" aria-label="Instellingen" title="Instellingen" onClick={() => go('instellingen')}><I n="gear" s={17} />{(s.status === 'fout' || s.status === 'offline') && s.token && <i className="dot" title="Niet bijgewerkt" />}</button></div>
    <button className="nv zoek" onClick={() => setUi({ quick: 'zoek' })}><I n="search" s={16} />Zoek<em>Ctrl K</em></button>
    {NAV.map(([v, i, l]) => nv(v, i, l, v === 'taken' ? open.length : 0))}{nv('gewoontes', 'flame', 'Gewoontes')}{nv('terugblik', 'chart', 'Terugblik')}
    <div className="prj"><div className="sec">Projecten<button className="ib" aria-label="Nieuw project" onClick={() => newProject('werk', d.projects.length)}><I n="plus" s={15} /></button></div>
      {d.projects.map(p => { const n = open.filter(t => t.project === p.id).length; return <button key={p.id} className={`nv ${project === p.id ? 'on' : ''}`} onClick={() => go('taken', p.id)}><Sq p={p.id} /><span className="el">{p.name || 'Naamloos project'}</span>{n > 0 && <em>{n}</em>}</button>; })}</div>
    <FocusPill />
    <div className="sec">Nog inplannen<span>{tray.length || ''}</span></div>
    <div className="tray">{tray.length ? tray.map(t => <div key={t.id} className="it" role="button" tabIndex={0} style={tint(t.project)} title="Sleep naar je agenda" onPointerDown={e => dragIn(e, t)} onKeyDown={e => { if (e.key === 'Enter') openItem(t.id); }}><i /><div><b className="el">{t.title || 'Naamloos'}</b><span className="mut el">{d.pr.get(t.project ?? '')?.name ?? 'Geen project'}</span></div><Dur t={t} /></div>) : <p className="mut leeg">Taken zonder datum verschijnen hier. Sleep ze naar je agenda.</p>}</div>
  </nav>;
};

const Mobile = () => {
  const { view, tray: shown, open } = useUi(), [more, setMore] = useState(false), tray = useTray(), d = useData();
  useEffect(() => setMore(false), [view, open]);
  return <>
    {(more || shown) && <><div className="scrim" onClick={() => { setMore(false); setUi({ tray: false }); }} /><div className="sheet">{more ? <Meer /> : <><div className="row"><h2>Nog inplannen</h2><div className="sp" /><button className="ib" aria-label="Sluiten" onClick={() => setUi({ tray: false })}><I n="x" /></button></div>{tray.map(t => <div className="it" key={t.id} style={tint(t.project)}><i /><button className="tn" onClick={() => openItem(t.id)}><b className="el">{t.title || 'Naamloos'}</b><span className="mut">{d.pr.get(t.project ?? '')?.name ?? 'Geen project'}</span></button><button className="btn sm" onClick={() => planIn(t)}>Plan in</button></div>)}{!tray.length && <p className="mut">Alles heeft een plek.</p>}</>}</div></>}
    <div className="low"><FocusPill />{view === 'agenda' && tray.length > 0 && <button className="tp" onClick={() => setUi({ tray: true })}><I n="inbox" s={17} />{tray.length} nog inplannen</button>}</div>
    <nav className="tab" aria-label="Menu">{NAV.slice(0, 2).map(b)}<button className="a" aria-label="Nieuw blokje" onClick={() => setUi({ quick: 'nieuw' })}><I n="plus" s={24} /></button>{b(NAV[2])}<button aria-label="Meer" aria-expanded={more} className={['notities', 'gewoontes', 'terugblik', 'instellingen'].includes(view) || more ? 'on' : ''} onClick={() => setMore(!more)}><I n="menu" s={25} /></button></nav></>;
  function b([v, i, l]: [View, IconName, string]) { return <button key={v} aria-label={l} aria-current={view === v ? 'page' : undefined} className={view === v ? 'on' : ''} onClick={() => go(v)}><I n={i} s={25} /></button>; }
};

const Ghost = () => { const g = useDrag(); if (!g?.ghost || g.task.date) return null; return <div className="ghost ev" style={{ ...tint(g.task.project), left: g.ghost.x, top: g.ghost.y }}><b>{g.task.title || 'Naamloos'}</b></div>; };

export const App = () => {
  const ui = useUi(), small = useSmall(), Page = PAGE[ui.view];
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setUi({ quick: 'zoek' }); return; }
      if (e.key === 'Escape' && !getUi().quick) { if ((e.target as HTMLElement).matches?.('input,textarea,select')) (e.target as HTMLElement).blur(); else closeItem(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || getUi().quick || (e.target as HTMLElement).matches?.('input,textarea,select')) return;
      if (e.key === 'n') { e.preventDefault(); setUi({ quick: 'nieuw' }); } else if (e.key === '/') { e.preventDefault(); setUi({ quick: 'zoek' }); }
      else if (getUi().view === 'agenda') { if (e.key === 't') setUi({ anchor: today() }); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); else if (e.key === 'd') setUi({ mode: 'dag' }); else if (e.key === 'w') setUi({ mode: 'week' }); else if (e.key === 'm') setUi({ mode: 'maand' }); }
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);
  return <div className={`app ${ui.open ? 'met' : ''}`}>{!small && <Side />}<main key={ui.view + (ui.project ?? '')}><Page /></main><Detail />{small && <Mobile />}<Quick /><Ghost />
    <div className="toasts" role="status">{ui.toast && <div className="toast">{ui.toast.text}{ui.toast.undo && <button onClick={() => { ui.toast!.undo!(); setUi({ toast: null }); }}>Ongedaan maken</button>}</div>}</div></div>;
};
