import { useEffect, useState } from 'react';
import { hm } from './dates.ts';
import { getMeta, setUi, toast } from './store.ts';
import { accountInfo, addKey, canPasskey, deleteAccount, join, leave, logIn, pairCode, rename, signUp, syncNow, unsent, useSync, type Account } from './sync.ts';
import qrcode from 'qrcode-generator';
import { vraag } from './Kies.tsx';
import { I, Logo } from './ui.tsx';

const say = (e: unknown) => e instanceof Error && !(e instanceof TypeError) ? e.message : 'Geen verbinding. Probeer het zo nog eens.';
const qr = (t: string) => { const q = qrcode(0, 'M'); q.addData(t); q.make(); return q.createDataURL(5, 0); };

/** Eerste scherm zolang er geen account is. Zonder account kan alleen als het echt even niet lukt. */
export const Welkom = ({ skip }: { skip: () => void }) => {
  const [name, setName] = useState(''), [code, setCode] = useState<string | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [last, setLast] = useState<Account | null>(null);
  const can = canPasskey(), [stuck, setStuck] = useState(!can || !navigator.onLine);
  useEffect(() => { void getMeta<Account>('account').then(a => { if (a) { setLast(a); setName(a.name); } }); }, []);
  const run = async (f: () => Promise<unknown>) => { setBusy(true); setErr(''); try { await f(); setUi({ quick: null }); } catch (e) { setErr(say(e)); setStuck(true); } finally { setBusy(false); } };
  const login = <button type="button" className={`btn big ${last ? 'k' : ''}`} disabled={busy} onClick={() => run(logIn)}>{last ? 'Log in' : 'Ik heb al een account'}</button>;
  return <main className="welkom">
    <div className="kunst" aria-hidden>{Array.from({ length: 11 }, (_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties} />)}</div>
    <form className="wf" onSubmit={e => { e.preventDefault(); if (code !== null) void run(() => join(code)); else if (last) void run(logIn); else if (name.trim()) void run(() => signUp(name)); }}>
      <Logo s={44} /><h1>{last ? `Hoi ${last.name}` : 'Welkom bij Blokje'}</h1>
      <p className="mut">{last ? 'Log weer in om verder te gaan. Wat op dit apparaat staat, is er nog.' : 'Maak een account. Daar wordt alles bewaard, zodat je op elk apparaat verder kunt.'}</p>
      {!can ? <p className="fout" role="alert">Deze browser kan geen account maken. Werk hem bij, of open Blokje in Chrome, Edge of Safari.</p>
        : code !== null ? <><label htmlFor="w-code">Code van je andere apparaat</label><input id="w-code" value={code} autoFocus onChange={e => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" spellCheck={false} />
          <p className="mut klein">Die vind je daar bij Instellingen, onder Apparaat toevoegen.</p><button className="btn big k" disabled={busy || code.replace(/\W/g, '').length !== 8}>Koppel</button><button type="button" className="btn big" onClick={() => { setCode(null); setErr(''); }}>Terug</button></>
        : <>{!last && <><label htmlFor="w-naam">Je naam</label><input id="w-naam" value={name} maxLength={40} onChange={e => setName(e.target.value)} autoComplete="given-name" />
          <p className="mut klein">Je logt in met je vingerafdruk, gezicht of schermvergrendeling. Geen wachtwoord nodig.</p><button className="btn big k" disabled={busy || !name.trim()}>Maak account</button></>}
          {login}<div className="links"><button type="button" onClick={() => { setCode(''); setErr(''); }}>Koppel met een code</button>{last && <button type="button" onClick={() => { setLast(null); setName(''); }}>Ander account</button>}</div></>}
      {err && <p className="fout" role="alert">{err}</p>}
      {stuck && <button type="button" className="btn big" onClick={skip}>Nu even zonder account</button>}
    </form></main>;
};

export const AccountCard = ({ ask }: { ask: () => void }) => {
  const s = useSync(), [name, setName] = useState(s.account?.name ?? ''), [pair, setPair] = useState<{ code: string; expires: number } | null>(null), [busy, setBusy] = useState(false), [, re] = useState(0);
  useEffect(() => { if (s.token) void accountInfo().then(r => { if (r.account) setName(r.account.name); }).catch(() => {}); }, [s.token]);
  useEffect(() => { if (!pair) return; const t = setTimeout(() => re(x => x + 1), Math.max(0, pair.expires - Date.now())); return () => clearTimeout(t); }, [pair]);
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); } catch (e) { toast(say(e)); } finally { setBusy(false); } };
  const live = pair && pair.expires > Date.now() ? pair : null, end = live && new Date(live.expires);
  const status = { uit: 'Uit', bezig: 'Bezig met bewaren', goed: 'Alles is bewaard', offline: 'Offline, wordt later bewaard', fout: 'Bewaren lukte niet, Blokje probeert het zo weer' }[s.status];
  if (!s.token || !s.account) return <div className="card"><h2>Account</h2><p className="mut">Nu staat alles alleen op dit apparaat. Met een account wordt het bewaard en kun je overal verder.</p><button className="btn k" onClick={ask}>Account maken of inloggen</button></div>;
  const out = async () => { await syncNow(); if (unsent() && !await vraag({ title: 'Toch uitloggen?', text: 'Nog niet alles is bewaard. Het blijft wel op dit apparaat staan.', yes: 'Log uit' })) return; await leave(); };
  return <div className="card acc"><div className="row"><i className="ava" aria-hidden>{s.account.name.slice(0, 1).toUpperCase()}</i><div className="sp"><input className="hn" value={name} maxLength={40} aria-label="Je naam" onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={() => { const n = name.trim(); if (!n) setName(s.account!.name); else if (n !== s.account!.name) void run(() => rename(n)); }} /><p className="mut">{status}</p></div><button className="ib" aria-label="Nu bijwerken" title="Nu bijwerken" disabled={busy} onClick={() => run(syncNow)}><I n="rep" /></button></div>
    {live && end && <div className="pair"><img src={qr(`${location.origin}/#koppel=${live.code}`)} alt="QR-code om te koppelen" width="132" height="132" /><div><b className="code num">{live.code.slice(0, 4)} {live.code.slice(4)}</b><p className="mut">Open Blokje op het andere apparaat en kies Koppel met een code. De code werkt één keer, tot {hm(end.getHours() * 60 + end.getMinutes())}.</p></div></div>}
    <div className="lijst">
      {!live && <button disabled={busy} onClick={() => run(async () => setPair(await pairCode()))}><I n="plus" />Apparaat toevoegen<span className="mut">met een code</span></button>}
      {canPasskey() && <button disabled={busy} onClick={() => run(async () => { await addKey(); toast('Passkey toegevoegd'); })}><I n="key" />Passkey op dit apparaat<span className="mut">om hier in te loggen</span></button>}
      <button disabled={busy} onClick={() => run(out)}><I n="out" />Log uit</button>
      <button className="rood" disabled={busy} onClick={async () => { if (await vraag({ title: 'Account verwijderen?', text: 'Al je taken, notities en projecten verdwijnen, op al je apparaten. Dit kan niet terug. Download eerst een back-up als je iets wilt houden.', yes: 'Verwijder', red: true })) void run(async () => { await deleteAccount(); toast('Je account is verwijderd'); }); }}><I n="bin" />Verwijder account</button>
    </div></div>;
};
