import { useSyncExternalStore } from 'react';
import type { Task } from './model.ts';

export type Spot = { zone: 'uren' | 'banen' | 'dag'; date: string; min: number };
type Locator = { at: (x: number, y: number) => Spot | null; scroll: (x: number, y: number) => void };
let locator: Locator | null = null;
export const setLocator = (l: Locator | null) => { locator = l; };
export const locate = (x: number, y: number) => locator?.at(x, y) ?? null;

/** Wat er nu versleept wordt, als voorvertoning. `til` verplaatst, `rek` verlengt, `land` komt uit een lijst. */
export type Drag = { task: Task; soort: 'til' | 'rek' | 'land' } | null;
let drag: Drag = null;
const subs = new Set<() => void>();
export const useDrag = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => drag);
export const setDrag = (d: Drag) => {
  const a = drag?.task, b = d?.task;
  if (a === b || (a && b && a.id === b.id && a.date === b.date && a.start === b.start && a.dur === b.dur && a.end === b.end)) return;
  drag = d; subs.forEach(f => f()); };

type Opt = { onStart?: () => void; onMove: (x: number, y: number) => void; onEnd: (ok: boolean) => void; onClick?: () => void };
/** Muis: slepen na 4 px. Vinger: eerst even vasthouden, zodat scrollen gewoon blijft werken. */
export const startDrag = (e: React.PointerEvent, o: Opt) => {
  if (e.button !== 0) return;
  e.stopPropagation();
  const touch = e.pointerType !== 'mouse', x0 = e.clientX, y0 = e.clientY, pid = e.pointerId;
  let x = x0, y = y0, active = false, far = false, hold = 0, loop = 0;
  const begin = () => {
    active = true; document.body.classList.add('dragging'); o.onStart?.(); if (touch) navigator.vibrate?.(12);
    loop = window.setInterval(() => { locator?.scroll(x, y); o.onMove(x, y); }, 30);
  };
  const stop = (ok: boolean, click = false) => {
    clearTimeout(hold); clearInterval(loop);
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel);
    removeEventListener('touchmove', noScroll); removeEventListener('keydown', key, true); removeEventListener('contextmenu', noMenu);
    document.body.classList.remove('dragging');
    // De browser stuurt hierna nog een klik; die mag niet op het net geopende scherm landen.
    if (active || click) { const eat = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 350); }
    // Vasthouden zonder te bewegen is gewoon een tik, ook als het toestel even hapert.
    if (active) o.onEnd(ok && far);
    if (click && !far) o.onClick?.();
  };
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== pid) return;
    x = ev.clientX; y = ev.clientY;
    if (Math.hypot(x - x0, y - y0) > 4) far = true;
    if (active) return o.onMove(x, y);
    const d = Math.hypot(x - x0, y - y0);
    if (touch) { if (d > 9) stop(false); } else if (d > 4) { begin(); o.onMove(x, y); }
  };
  const up = (ev: PointerEvent) => { if (ev.pointerId === pid) stop(true, true); };
  const cancel = (ev: PointerEvent) => { if (ev.pointerId === pid) stop(false); };
  const noScroll = (ev: TouchEvent) => { if (active && ev.cancelable) ev.preventDefault(); };
  const noMenu = (ev: Event) => ev.preventDefault();
  const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && active) { ev.stopPropagation(); stop(false); } };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel);
  addEventListener('touchmove', noScroll, { passive: false }); addEventListener('keydown', key, true);
  if (touch) { hold = window.setTimeout(begin, 280); addEventListener('contextmenu', noMenu); }
};
