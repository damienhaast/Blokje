import { useSyncExternalStore } from 'react';
import { dirtyRecs, dropEmptySeed, getData, getMeta, markAllDirty, merge, setMeta, whenDirty, wire } from './store.ts';
import { remindAt } from './model.ts';
import { hm } from './dates.ts';

type State = { token: string | null; status: 'uit' | 'bezig' | 'goed' | 'offline' | 'fout'; push: boolean };
let st: State = { token: null, status: 'uit', push: false };
const subs = new Set<() => void>();
const set = (p: Partial<State>) => { st = { ...st, ...p }; subs.forEach(f => f()); };
export const useSync = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => st);

const call = async (path: string, method = 'GET', body?: unknown) => {
  const r = await fetch(`/api/${path}`, { method, headers: { ...(st.token ? { authorization: `Bearer ${st.token}` } : {}), 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.fout ?? 'De server reageert niet'), { status: r.status });
  return j;
};

let running = false, again = false, timer = 0;
export const syncNow = async (): Promise<void> => {
  if (!st.token) return;
  if (running) { again = true; return; }
  running = true; set({ status: 'bezig' });
  try {
    for (let i = 0; i < 200; i++) {
      const sent = dirtyRecs(100), since = (await getMeta<number>('cursor')) ?? 0;
      const r = await call('sync', 'POST', { since, items: sent.map(wire) });
      await merge(sent, r.items);
      if (r.cursor !== since) await setMeta('cursor', r.cursor);
      if (!r.more && !dirtyRecs(1).length) break;
    }
    set({ status: 'goed' });
  } catch (e) {
    if ((e as { status?: number }).status === 401) { await setMeta('token', undefined); set({ token: null, status: 'uit', push: false }); }
    else set({ status: navigator.onLine && (e as { status?: number }).status ? 'fout' : 'offline' });
  } finally { running = false; if (again) { again = false; void syncNow(); } }
};
const soon = () => { clearTimeout(timer); timer = window.setTimeout(() => void syncNow(), 900); };

const use = async (token: string) => { await setMeta('cursor', 0); await setMeta('token', token); await markAllDirty(); set({ token }); await syncNow(); upgradePush(); };
export const createSpace = async () => use((await call('space', 'POST', {})).token);
export const join = async (code: string) => { const { token } = await call('join', 'POST', { code }); dropEmptySeed(); await use(token); };
export const pairCode = (): Promise<{ code: string; expires: number }> => call('pair', 'POST', {});
export const leave = async () => { localStorage.removeItem('meldingen'); await call('device', 'DELETE').catch(() => {}); await setMeta('token', undefined); await setMeta('cursor', undefined); set({ token: null, status: 'uit', push: false }); };

// ---- Meldingen
export const canNotify = () => 'Notification' in window && 'serviceWorker' in navigator;
// Kan in een verse browser lang duren. Lukt het nu niet, dan probeert de volgende start het opnieuw.
let subscribing: Promise<void> | null = null;
const subscribe = () => subscribing ??= (async () => {
  const reg = await navigator.serviceWorker.ready, { key } = await call('push-key');
  const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const sub = await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  if (!localStorage.getItem('meldingen')) { await sub.unsubscribe(); return; }
  await call('subscribe', 'POST', { endpoint: sub.endpoint });
  localStorage.setItem('meldingen', '2'); set({ push: true });
})().finally(() => { subscribing = null; });
const upgradePush = () => {
  if (st.token && 'PushManager' in window && canNotify() && Notification.permission === 'granted' && localStorage.getItem('meldingen') === '1') void subscribe().catch(() => {});
};
export const enablePush = async (): Promise<'push' | 'open'> => {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Meldingen staan uit voor Blokje. Zet ze aan in de instellingen van je browser of telefoon.');
  localStorage.setItem('meldingen', '1');
  if (!st.token || !('PushManager' in window)) { set({ push: true }); return 'open'; }
  const done = await Promise.race([subscribe().then(() => true, () => false), new Promise<false>(r => setTimeout(() => r(false), 12_000))]);
  if (!done) { set({ push: true }); return 'open'; }
  return 'push';
};
export const disablePush = async () => {
  localStorage.removeItem('meldingen'); set({ push: false });
  await (await (await navigator.serviceWorker.ready).pushManager?.getSubscription())?.unsubscribe();
  if (st.token) await call('subscribe', 'DELETE').catch(() => {});
};
// Zonder push meldt de app zelf, zolang hij open is.
const shown = new Set<string>();
const tick = async () => {
  if (localStorage.getItem('meldingen') !== '1' || !canNotify() || Notification.permission !== 'granted') return;
  const now = Date.now();
  for (const t of getData().tasks) {
    const at = remindAt(t);
    if (at == null || at > now || at < now - 90_000 || shown.has(t.id + at)) continue;
    shown.add(t.id + at);
    await (await navigator.serviceWorker.ready).showNotification(t.title || 'Naamloos blokje', { body: `Begint om ${hm(t.start!)}`, icon: '/icon-192.png', tag: t.id, data: t.id });
  }
};

export const startSync = async () => {
  whenDirty(soon);
  setInterval(() => void tick(), 20_000);
  const token = (await getMeta<string>('token')) ?? null;
  set({ token, push: canNotify() && Notification.permission === 'granted' && !!localStorage.getItem('meldingen') });
  void syncNow(); upgradePush();
  addEventListener('online', () => { void syncNow(); upgradePush(); });
  addEventListener('offline', () => { if (st.token) set({ status: 'offline' }); });
  document.addEventListener('visibilitychange', () => void syncNow());
  setInterval(() => { if (!document.hidden) void syncNow(); }, 30_000);
};
