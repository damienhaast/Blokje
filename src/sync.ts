import { useSyncExternalStore } from 'react';
import { dirtyRecs, dropEmptySeed, getData, getMeta, markAllDirty, merge, rondAf, setMeta, setRemind, whenDirty, wipe, wire } from './store.ts';
import { remindAt, VOORAF } from './model.ts';
import { vraag } from './Kies.tsx';
import { hm } from './dates.ts';

export type Account = { id: string; name: string };
type State = { token: string | null; account: Account | null; status: 'uit' | 'bezig' | 'goed' | 'offline' | 'fout'; push: boolean };
let st: State = { token: null, account: null, status: 'uit', push: false };
const subs = new Set<() => void>();
const set = (p: Partial<State>) => { st = { ...st, ...p }; subs.forEach(f => f()); };
export const useSync = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => st);

const call = async (path: string, method = 'GET', body?: unknown) => {
  const r = await fetch(`/api/${path}`, { method, headers: { ...(st.token ? { authorization: `Bearer ${st.token}` } : {}), 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.fout ?? 'De server reageert niet'), { status: r.status });
  return j;
};

// Alleen als dit apparaat bij is, anders overschrijf je een afspraak die je ergens anders net verzette.
const sluit = () => { if (!document.hidden && !running && (!st.token || st.status === 'goed')) { rondAf(); if (st.token && getData().settings.remind === undefined) setRemind(VOORAF); } };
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
  } finally { running = false; sluit(); if (again) { again = false; void syncNow(); } }
};
const soon = () => { clearTimeout(timer); timer = window.setTimeout(() => void syncNow(), 900); };

const use = async (token: string) => { await setMeta('cursor', 0); await setMeta('token', token); await markAllDirty(); set({ token }); await syncNow(); upgradePush(); };
/** Binnen bij een account. Wat al op dit apparaat stond gaat mee, behalve als het van een ander account is. */
const enter = async ({ token, account }: { token: string; account: Account | null }, isNew: boolean) => {
  const last = await getMeta<Account>('account');
  if (last && last.id !== account?.id) {
    if (unsent() && !await vraag({ title: 'Niet bewaard werk weggooien?', text: `Op dit apparaat staat nog werk van ${last.name} dat niet is bewaard.`, yes: 'Weggooien', red: true })) throw new Error(`Log eerst in als ${last.name} om het te bewaren.`);
    await wipe();
  } else if (!isNew) dropEmptySeed();
  await setMeta('account', account ?? undefined); set({ account });
  await use(token);
};
export const join = async (code: string) => enter(await call('join', 'POST', { code }), false);

// ---- Account met passkey
const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const raw = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const canPasskey = () => 'PublicKeyCredential' in window && !!AuthenticatorAttestationResponse.prototype.getPublicKey;
const stopped = (e: Error): never => { throw new Error(e.name === 'NotAllowedError' ? 'Niet gelukt of geannuleerd. Probeer het opnieuw.' : e.name === 'InvalidStateError' ? 'Dit apparaat heeft al een passkey voor je account.' : 'Dit apparaat kan geen passkey maken.'); };
const makeKey = async (kind: 'new' | 'add', name: string) => {
  const b = await call('begin', 'POST', { kind }) as { challenge: string; account: string; keys: string[] };
  const c = await navigator.credentials.create({ publicKey: {
    challenge: raw(b.challenge), rp: { id: location.hostname, name: 'Blokje' }, user: { id: new TextEncoder().encode(b.account), name, displayName: name },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], excludeCredentials: b.keys.map(id => ({ type: 'public-key', id: raw(id) })),
    authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' }, attestation: 'none', timeout: 300_000,
  } }).catch(stopped) as PublicKeyCredential;
  const r = c.response as AuthenticatorAttestationResponse;
  return call(kind, 'POST', { name, id: c.id, clientData: b64(r.clientDataJSON), authData: b64(r.getAuthenticatorData()), spki: b64(r.getPublicKey()!), alg: r.getPublicKeyAlgorithm() });
};
export const signUp = async (name: string) => enter(await makeKey('new', name.trim()), true);
export const addKey = async () => { await makeKey('add', st.account!.name); };
export const logIn = async () => {
  const b = await call('begin', 'POST', { kind: 'login' });
  const c = await navigator.credentials.get({ publicKey: { challenge: raw(b.challenge), rpId: location.hostname, userVerification: 'required', timeout: 300_000 } }).catch(stopped) as PublicKeyCredential;
  const r = c.response as AuthenticatorAssertionResponse;
  await enter(await call('login', 'POST', { id: c.id, clientData: b64(r.clientDataJSON), authData: b64(r.authenticatorData), signature: b64(r.signature) }), false);
};
export const rename = async (name: string) => { const { account } = await call('account', 'POST', { name }); await setMeta('account', account); set({ account }); };
export const accountInfo = async () => { const r = await call('account') as { account: Account | null; keys: number }; if (r.account) { await setMeta('account', r.account); set({ account: r.account }); } return r; };
export const unsent = () => dirtyRecs(1).length > 0;
export const deleteAccount = async () => {
  await call('account', 'DELETE'); localStorage.removeItem('meldingen');
  await setMeta('token', undefined); await setMeta('cursor', undefined); await setMeta('account', undefined); await wipe();
  set({ token: null, account: null, status: 'uit', push: false });
};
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
    const at = remindAt(t, getData().settings);
    if (at == null || at > now || at < now - 90_000 || shown.has(t.id + at)) continue;
    shown.add(t.id + at);
    await (await navigator.serviceWorker.ready).showNotification(t.title || 'Naamloos blokje', { body: `Begint om ${hm(t.start!)}`, icon: '/icon-192.png', tag: t.id, data: t.id });
  }
};

export const startSync = async () => {
  whenDirty(soon);
  setInterval(() => { void tick(); sluit(); }, 20_000);
  const token = (await getMeta<string>('token')) ?? null, account = (await getMeta<Account>('account')) ?? null;
  set({ token, account, push: canNotify() && Notification.permission === 'granted' && !!localStorage.getItem('meldingen') });
  void syncNow(); upgradePush(); sluit();
  addEventListener('online', () => { void syncNow(); upgradePush(); });
  addEventListener('offline', () => { if (st.token) set({ status: 'offline' }); });
  document.addEventListener('visibilitychange', () => void syncNow());
  setInterval(() => { if (!document.hidden) void syncNow(); }, 30_000);
};
