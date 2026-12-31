import { useEffect, useState } from 'react';
import { KLAAR } from './model.ts';
import { closeItem, getUi, go, openItem, setUi, stopFocus, useData, useUi, type View } from './store.ts';
import { today } from './dates.ts';
import { Agenda, dragIn, step, useSmall } from './Agenda.tsx';
import { Detail, klok, planIn, useElapsed } from './Detail.tsx';
import { Quick } from './Quick.tsx';
import { Gewoontes, Instellingen, Meer, Notities, Taken, Terugblik, Vandaag } from './pages.tsx';
import { useDrag } from './drag.ts';
import { Fold, Thumb, useFold, useLeaving, usePresence } from './motion.tsx';
import { useSync } from './sync.ts';
import { Welkom } from './Account.tsx';
import { editCat, editProject, newCat, newProject, ProjectEdit } from './Project.tsx';
import { AreaSeg, Dur, I, Logo, Planned, plek, Sq, tint, type IconName } from './ui.tsx';

const NAV: [View, IconName, string][] = [['vandaag', 'sun', 'Vandaag'], ['agenda', 'cal', 'Agenda'], ['taken', 'task', 'Taken'], ['notities', 'note', 'Notities']];
const PAGE = { agenda: Agenda, vandaag: Vandaag, taken: Taken, notities: Notities, gewoontes: Gewoontes, terugblik: Terugblik, instellingen: Instellingen };

const useTray = () => { const d = useData(), { area } = useUi(); return d.tasks.filter(t => !t.date && t.status !== KLAAR && (area === 'alles' || !d.cat.has(area) || t.area === area)).sort((a, b) => (a.deadline ?? 'z') < (b.deadline ?? 'z') ? -1 : a.deadline === b.deadline ? b.created - a.created : 1); };
const FocusPill = () => { const el = useElapsed(), d = useData(), t = el && d.byId.get(el.id); return t && el ? <div className="fp"><button onClick={() => openItem(t.id)}><b className="num">{klok(t.spent + el.sec)}</b><span className="el">{t.title || 'Naamloos'}</span></button><button className="ib" aria-label="Pauze" onClick={stopFocus}><I n="pause" s={16} /></button></div> : null; };

const Side = () => {
  const d = useData(), { view, project, area } = useUi(), tray = useTray(), s = useSync(), open = d.tasks.filter(t => t.status !== KLAAR), drag = useDrag();
  const [pShut, foldP] = useFold('projecten'), [tShut, foldT] = useFold('inplannen'), cards = useLeaving(tray, t => t.id);
  const nv = (v: View, i: IconName, l: string, n?: number) => <button key={v} className={`nv ${view === v && !project ? 'on' : ''}`} aria-current={view === v && !project ? 'page' : undefined} onClick={() => go(v)}><I n={i} s={17} />{l}{!!n && <em key={n}>{n}</em>}</button>;
  return <nav className="side" aria-label="Menu">
    <div className="brand"><Logo />Blokje<div className="sp" /><button className="ib" aria-label="Instellingen" title="Instellingen" onClick={() => go('instellingen')}><I n="gear" s={17} />{(s.status === 'fout' || s.status === 'offline') && s.token && <i className="dot" title="Niet bijgewerkt" />}</button></div>
    <button className="nv zoek" onClick={() => setUi({ quick: 'zoek' })}><I n="search" s={16} />Zoek<em>Ctrl K</em></button>
    <AreaSeg />
    <div className="navs">{NAV.map(([v, i, l]) => nv(v, i, l, v === 'taken' ? open.length : 0))}{nv('gewoontes', 'flame', 'Gewoontes')}{nv('terugblik', 'chart', 'Terugblik')}<Thumb /></div>
    <div className={`prj ${pShut ? 'dicht' : ''}`}><div className="sec"><button className="vk" aria-expanded={!pShut} onClick={foldP}>Categorieën<I n="down" s={15} /></button><button className="ib" aria-label="Nieuwe categorie" title="Nieuwe categorie" onClick={() => { if (pShut) foldP(); newCat(); }}><I n="plus" s={15} /></button></div>
      <div className="rol"><Fold shut={pShut}>{d.cats.filter(c => area === 'alles' || !d.cat.has(area) || c.id === area).map(c => <div key={c.id} className="catg"><div className="cath"><button className="cn" title="Categorie aanpassen" onClick={() => editCat(c)}><Sq p={{ project: null, area: c.id }} /><span className="el">{c.name}</span></button><button className="ib" aria-label={`Nieuw project in ${c.name}`} title="Nieuw project" onClick={() => newProject(c.id)}><I n="plus" s={15} /></button></div>
        {d.projects.filter(p => p.area === c.id).map(p => { const n = open.filter(t => t.project === p.id).length; return <div key={p.id} className="nvr"><button className={`nv ${project === p.id ? 'on' : ''}`} onClick={() => go('taken', p.id)} onDoubleClick={() => editProject(p)}><Sq p={p.id} /><span className="el">{p.name || 'Naamloos project'}</span>{n > 0 && <em key={n}>{n}</em>}</button><button className="ib" aria-label={`${p.name} aanpassen`} title="Aanpassen" onClick={() => editProject(p)}><I n="pen" s={15} /></button></div>; })}</div>)}<Thumb /></Fold></div></div>
    <FocusPill />
    <div className="sec"><button className="vk" aria-expanded={!tShut} onClick={foldT}>Nog inplannen<I n="down" s={15} /></button><span key={tray.length}>{tray.length || ''}</span></div>
    <Fold shut={tShut}><div className="tray">{cards.length ? cards.map(({ k, x: t, out, fresh }) => <div key={k} data-id={t.id} inert={out} className={`it ${out ? 'rij-uit' : fresh ? 'rij-in' : ''} ${drag?.task.id === t.id ? 'weg' : ''}`} role="button" tabIndex={0} style={tint(t)} title="Sleep naar je agenda" onPointerDown={e => dragIn(e, t)} onKeyDown={e => { if (e.key === 'Enter') openItem(t.id); }}><i /><div><b className="el">{t.title || 'Naamloos'}</b><span className="mut el">{plek(t, d)}</span></div><Dur t={t} /></div>) : <Planned />}</div></Fold>
  </nav>;
};

const Mobile = () => {
  const { view, project, tray: shown, open } = useUi(), [more, setMore] = useState(false), tray = useTray(), d = useData();
  useEffect(() => setMore(false), [view, open, project]);
  const [sheet, leaving] = usePresence(more ? 'meer' : shown ? 'bak' : null), cards = useLeaving(tray, t => t.id), close = () => { setMore(false); setUi({ tray: false }); };
  return <>
    {sheet && <><div className={`scrim ${leaving ? 'uit' : ''}`} onClick={close} /><div className={`sheet ${leaving ? 'uit' : ''}`} inert={leaving}>{sheet === 'meer' ? <Meer /> : <><div className="row"><h2>Nog inplannen</h2><div className="sp" /><button className="ib" aria-label="Sluiten" onClick={() => setUi({ tray: false })}><I n="x" /></button></div>{cards.map(({ k, x: t, out, fresh }) => <div className={`it ${out ? 'rij-uit' : fresh ? 'rij-in' : ''}`} inert={out} key={k} style={tint(t)}><i /><button className="tn" onClick={() => openItem(t.id)}><b className="el">{t.title || 'Naamloos'}</b><span className="mut">{plek(t, d)}</span></button><button className="btn sm" onClick={() => planIn(t)}>Plan in</button></div>)}{!cards.length && <Planned />}</>}</div></>}
    <div className="low"><FocusPill />{view === 'agenda' && tray.length > 0 && <button className="tp" onClick={() => setUi({ tray: true })}><I n="inbox" s={17} />{tray.length} nog inplannen</button>}</div>
    <nav className="tab" aria-label="Menu">{NAV.slice(0, 2).map(b)}<button className="a" aria-label="Nieuw blokje" onClick={() => setUi({ quick: 'nieuw' })}><I n="plus" s={24} /></button>{b(NAV[2])}<button aria-label="Meer" aria-expanded={more} className={['notities', 'gewoontes', 'terugblik', 'instellingen'].includes(view) || more ? 'on' : ''} onClick={() => setMore(!more)}><I n="menu" s={25} /></button><Thumb /></nav></>;
  function b([v, i, l]: [View, IconName, string]) { return <button key={v} aria-label={l} aria-current={view === v ? 'page' : undefined} className={view === v ? 'on' : ''} onClick={() => go(v)}><I n={i} s={25} /></button>; }
};

const Toast = () => {
  const { toast } = useUi(), [t, leaving] = usePresence(toast, 260);
  return <div className="toasts" role="status">{t && <div key={t.text} className={`toast ${leaving ? 'uit' : ''}`} inert={leaving}>{t.text}{t.undo && <button onClick={() => { t.undo!(); setUi({ toast: null }); }}>Ongedaan maken</button>}</div>}</div>;
};

export const App = () => {
  const ui = useUi(), small = useSmall(), Page = PAGE[ui.view], { token, account } = useSync(), [skip, setSkip] = useState(false);
  useEffect(() => { const f = () => setSkip(false); addEventListener('welkom', f); return () => removeEventListener('welkom', f); }, []);
  const gate = !(token && account) && !skip;
  useEffect(() => {
    if (gate) return;
    const key = (e: KeyboardEvent) => {
      // Staat er een paneeltje of vraag open, dan zijn de toetsen daarvoor.
      if (getUi().edit || document.querySelector('[popover]:popover-open,.vraag[open]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setUi({ quick: 'zoek' }); return; }
      if (e.key === 'Escape' && !getUi().quick) { if ((e.target as HTMLElement).matches?.('input,textarea,select')) (e.target as HTMLElement).blur(); else closeItem(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || getUi().quick || (e.target as HTMLElement).matches?.('input,textarea,select')) return;
      if (e.key === 'n') { e.preventDefault(); setUi({ quick: 'nieuw' }); } else if (e.key === '/') { e.preventDefault(); setUi({ quick: 'zoek' }); }
      else if (getUi().view === 'agenda') { if (e.key === 't') setUi({ anchor: today() }); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); else if (e.key === 'd') setUi({ mode: 'dag' }); else if (e.key === 'w') setUi({ mode: 'week' }); else if (e.key === 'm') setUi({ mode: 'maand' }); }
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [gate]);
  if (gate) return <div className="app"><Welkom skip={() => setSkip(true)} /><Toast /></div>;
  return <div className={`app ${ui.open ? 'met' : ''}`}>{!small && <Side />}<main><Page key={ui.view + (ui.project ?? '')} /></main><Detail />{small && <Mobile />}<Quick /><ProjectEdit /><Toast /></div>;
};
