import { readAnswer, usable, verify } from './passkey';

type Incoming = { id: string; data: unknown; updated: number; deleted: 0 | 1; remind: number | null };
type Session = { space: string; hash: string };

const MAX_BODY = 1_000_000, MAX_ITEMS = 300, PAGE = 500, SPACE_LIMIT = 20_000;
const PUSH_HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'];
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const fail = (status: number, fout: string) => json({ fout }, status);
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hash = async (s: string) => b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const token = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const pairCode = () => {
  let out = '';
  while (out.length < 8) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 248 && out.length < 8) out += LETTERS[b % 31];
  return out;
};

async function body(req: Request): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get('content-length') ?? MAX_BODY + 1) > MAX_BODY) return null;
  try { const v: unknown = await req.json(); return v && typeof v === 'object' ? v as Record<string, unknown> : null; } catch { return null; }
}

async function session(req: Request, env: Env): Promise<Session | null> {
  const t = req.headers.get('authorization')?.match(/^Bearer ([\w-]{43})$/)?.[1];
  if (!t) return null;
  const h = await hash(t);
  const row = await env.DB.prepare('SELECT space FROM devices WHERE token_hash = ?').bind(h).first<{ space: string }>();
  return row && { space: row.space, hash: h };
}

const valid = (i: unknown): i is Incoming => {
  if (!i || typeof i !== 'object') return false;
  const x = i as Record<string, unknown>;
  return typeof x.id === 'string' && x.id.length > 0 && x.id.length <= 80 && Number.isSafeInteger(x.updated) && (x.deleted === 0 || x.deleted === 1)
    && (x.remind === null || Number.isSafeInteger(x.remind)) && !!x.data && typeof x.data === 'object';
};

async function sync(req: Request, env: Env, s: Session) {
  const b = await body(req);
  if (!b || !Array.isArray(b.items) || b.items.length > MAX_ITEMS || !b.items.every(valid) || !Number.isSafeInteger(b.since)) return fail(400, 'Ongeldige gegevens');
  const items = b.items as Incoming[], since = b.since as number;
  // Een apparaat met een klok die ver voorloopt mag latere wijzigingen niet blijven overschrijven.
  const cap = Date.now() + 60_000;
  const read = env.DB.prepare('SELECT id, data, updated, deleted, seq FROM items WHERE space = ? AND seq > ? ORDER BY seq, id LIMIT ?').bind(s.space, since, PAGE);
  let rows;
  if (items.length) {
    const { n } = (await env.DB.prepare('SELECT count(*) n FROM items WHERE space = ?').bind(s.space).first<{ n: number }>())!;
    if (n > SPACE_LIMIT) return fail(413, 'Opslag vol');
    // Eén transactie. Elk item krijgt een eigen volgnummer, zodat ophalen per pagina niets overslaat.
    const res = await env.DB.batch<Row>([
      env.DB.prepare(`INSERT INTO items (space, id, data, updated, deleted, remind, seq)
        SELECT ?1, value->>'id', value->'data', min(value->>'updated', ?3), value->>'deleted', value->>'remind', (SELECT seq FROM spaces WHERE id = ?1) + key + 1
        FROM json_each(?2) WHERE true
        ON CONFLICT (space, id) DO UPDATE SET data = excluded.data, updated = excluded.updated, deleted = excluded.deleted, remind = excluded.remind, seq = excluded.seq
        WHERE excluded.updated > items.updated`).bind(s.space, JSON.stringify(items), cap),
      env.DB.prepare('UPDATE spaces SET seq = seq + ? WHERE id = ?').bind(items.length, s.space),
      read,
    ]);
    rows = res[2].results;
  } else rows = (await read.all<Row>()).results;
  return json({
    items: rows.map(r => ({ id: r.id, data: JSON.parse(r.data), updated: r.updated, deleted: r.deleted })),
    cursor: rows.at(-1)?.seq ?? since, more: rows.length === PAGE,
  });
}
type Row = { id: string; data: string; updated: number; deleted: number; seq: number };

type Account = { id: string; name: string };
const text = (v: unknown, max = 4000) => typeof v === 'string' && v.length > 0 && v.length <= max ? v : null;
const cleanName = (v: unknown) => { const n = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''; return n && n.length <= 40 ? n : null; };
const newDevice = async (env: Env, space: string) => { const t = token(); await env.DB.prepare('INSERT INTO devices VALUES (?, ?, ?)').bind(await hash(t), space, Date.now()).run(); return t; };
const accountOf = (env: Env, space: string) => env.DB.prepare('SELECT id, name FROM accounts WHERE space = ?').bind(space).first<Account>();
/** Een uitdaging geldt één keer: hij wordt meteen weggehaald. */
async function answer(req: Request, env: Env, b: Record<string, unknown>, kind: string) {
  const c = text(b.clientData), a = text(b.authData); if (!c || !a) return null;
  const r = await readAnswer(c, a, kind === 'login' ? 'webauthn.get' : 'webauthn.create', new URL(req.url)).catch(() => null); if (!r) return null;
  const row = await env.DB.prepare('DELETE FROM challenges WHERE hash = ? AND kind = ? AND expires > ? RETURNING account').bind(await hash(r.challenge), kind, Date.now()).first<{ account: string | null }>();
  return row && { counter: r.counter, account: row.account };
}
/** Account maken, inloggen en passkeys. Geeft null als het pad hier niet hoort. */
async function account(req: Request, env: Env, path: string, s: Session | null): Promise<Response | null> {
  if (path === 'begin' && req.method === 'POST') {
    const kind = (await body(req))?.kind; if (kind !== 'new' && kind !== 'login' && kind !== 'add') return fail(400, 'Ongeldige gegevens');
    const mine = kind === 'add' && s ? await accountOf(env, s.space) : null;
    if (kind === 'add' && !mine) return fail(401, 'Log opnieuw in');
    const challenge = token(), id = kind === 'new' ? crypto.randomUUID() : mine?.id ?? null;
    const [, , keys] = await env.DB.batch<{ id: string }>([
      env.DB.prepare('DELETE FROM challenges WHERE expires < ?').bind(Date.now()),
      env.DB.prepare('INSERT INTO challenges VALUES (?, ?, ?, ?)').bind(await hash(challenge), kind, id, Date.now() + 10 * 60_000),
      env.DB.prepare('SELECT id FROM passkeys WHERE account = ?').bind(mine?.id ?? ''),
    ]);
    return json({ challenge, account: id, keys: keys.results.map(k => k.id) });
  }
  if ((path === 'new' || path === 'add') && req.method === 'POST') {
    const b = await body(req) ?? {}, id = text(b.id, 1400), spki = text(b.spki), alg = Number(b.alg), name = path === 'new' ? cleanName(b.name) : '';
    if (name === null) return fail(400, 'Vul een naam in van hooguit 40 tekens');
    if (!id || !spki || !await usable(spki, alg)) return fail(400, 'Dit apparaat wordt niet ondersteund');
    const a = await answer(req, env, b, path); if (!a?.account) return fail(400, 'Dat lukte niet. Probeer het opnieuw.');
    if (await env.DB.prepare('SELECT 1 FROM passkeys WHERE id = ?').bind(id).first()) return fail(409, 'Deze passkey is al in gebruik');
    const now = Date.now(), key = env.DB.prepare('INSERT INTO passkeys VALUES (?, ?, ?, ?, ?, ?)').bind(id, a.account, spki, alg, a.counter, now);
    if (path === 'add') {
      if (!s || (await accountOf(env, s.space))?.id !== a.account) return fail(401, 'Log opnieuw in');
      await key.run(); return json({ ok: true });
    }
    // Was dit apparaat al gekoppeld aan een ruimte zonder account, dan hoort die voortaan bij dit account.
    const old = s && !await accountOf(env, s.space) ? s.space : null, space = old ?? crypto.randomUUID();
    if (!old) {
      const made = await env.DB.prepare('INSERT INTO spaces (id, created) SELECT ?1, ?2 WHERE (SELECT count(*) FROM spaces) < ?3').bind(space, now, Number(env.MAX_SPACES)).run();
      if (!made.meta.changes) return fail(403, 'Er kunnen nu geen nieuwe accounts bij');
    }
    await env.DB.batch([env.DB.prepare('INSERT INTO accounts VALUES (?, ?, ?, ?)').bind(a.account, name, space, now), key]);
    return json({ token: await newDevice(env, space), account: { id: a.account, name } });
  }
  if (path === 'login' && req.method === 'POST') {
    const b = await body(req) ?? {}, id = text(b.id, 1400), sig = text(b.signature), a = await answer(req, env, b, 'login');
    if (!id || !sig || !a) return fail(400, 'Inloggen lukte niet. Probeer het opnieuw.');
    const k = await env.DB.prepare('SELECT p.spki, p.alg, p.counter, a.id, a.name, a.space FROM passkeys p JOIN accounts a ON a.id = p.account WHERE p.id = ?').bind(id).first<{ spki: string; alg: number; counter: number; id: string; name: string; space: string }>();
    if (!k) return fail(404, 'Dit account bestaat niet meer');
    const good = await verify(b.clientData as string, b.authData as string, sig, k).catch(() => false);
    // Een teller die terugloopt wijst op een gekopieerde sleutel.
    if (!good || ((a.counter || k.counter) && a.counter <= k.counter)) return fail(400, 'Inloggen lukte niet. Probeer het opnieuw.');
    await env.DB.prepare('UPDATE passkeys SET counter = ? WHERE id = ?').bind(a.counter, id).run();
    return json({ token: await newDevice(env, k.space), account: { id: k.id, name: k.name } });
  }
  if (path !== 'account') return null;
  const mine = s && await accountOf(env, s.space); if (!s) return fail(401, 'Log opnieuw in');
  if (req.method === 'GET') return json({ account: mine, keys: mine ? (await env.DB.prepare('SELECT count(*) n FROM passkeys WHERE account = ?').bind(mine.id).first<{ n: number }>())!.n : 0 });
  if (!mine) return fail(404, 'Geen account');
  if (req.method === 'POST') {
    const name = cleanName((await body(req))?.name); if (!name) return fail(400, 'Vul een naam in van hooguit 40 tekens');
    await env.DB.prepare('UPDATE accounts SET name = ? WHERE id = ?').bind(name, mine.id).run(); return json({ account: { id: mine.id, name } });
  }
  if (req.method === 'DELETE') {
    await env.DB.batch([...['subs', 'pairs', 'devices', 'items'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE space = ?`).bind(s.space)),
      env.DB.prepare('DELETE FROM passkeys WHERE account = ?').bind(mine.id), env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(mine.id), env.DB.prepare('DELETE FROM spaces WHERE id = ?').bind(s.space)]);
    return json({ ok: true });
  }
  return fail(404, 'Niet gevonden');
}

async function api(req: Request, env: Env, path: string): Promise<Response> {
  const ip = req.headers.get('cf-connecting-ip') ?? 'lokaal';
  const strict = path === 'begin' || path === 'join';
  const { success } = await (strict ? env.STRICT : env.NORMAAL).limit({ key: `${strict ? path : 'api'}:${ip}` });
  if (!success) return fail(429, 'Even wachten, te veel pogingen');

  if (path === 'push-key' && req.method === 'GET') return json({ key: env.VAPID_PUBLIC });

  if (path === 'join' && req.method === 'POST') {
    const code = String((await body(req))?.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 8) return fail(400, 'Een code heeft acht tekens');
    const row = await env.DB.prepare('DELETE FROM pairs WHERE code_hash = ? AND expires > ? RETURNING space').bind(await hash(code), Date.now()).first<{ space: string }>();
    if (!row) return fail(404, 'Deze code klopt niet of is verlopen');
    return json({ token: await newDevice(env, row.space), account: await accountOf(env, row.space) });
  }

  const s = await session(req, env), done = await account(req, env, path, s);
  if (done) return done;
  if (!s) return fail(401, 'Dit apparaat is niet gekoppeld');

  if (path === 'sync' && req.method === 'POST') return sync(req, env, s);
  if (path === 'pair' && req.method === 'POST') {
    const code = pairCode(), expires = Date.now() + 10 * 60_000;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM pairs WHERE space = ? OR expires < ?').bind(s.space, Date.now()),
      env.DB.prepare('INSERT INTO pairs VALUES (?, ?, ?)').bind(await hash(code), s.space, expires),
    ]);
    return json({ code, expires });
  }
  if (path === 'device' && req.method === 'DELETE') {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM subs WHERE token_hash = ?').bind(s.hash),
      env.DB.prepare('DELETE FROM devices WHERE token_hash = ?').bind(s.hash),
    ]);
    return json({ ok: true });
  }
  if (path === 'subscribe' && req.method === 'POST') {
    const endpoint = String((await body(req))?.endpoint ?? '');
    let u: URL; try { u = new URL(endpoint); } catch { return fail(400, 'Ongeldig adres'); }
    const known = PUSH_HOSTS.some(h => h.startsWith('.') ? u.hostname.endsWith(h) : u.hostname === h);
    if (u.protocol !== 'https:' || !known || endpoint.length > 1000) return fail(400, 'Onbekende meldingendienst');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM subs WHERE token_hash = ? OR endpoint = ?').bind(s.hash, endpoint),
      env.DB.prepare('INSERT INTO subs VALUES (?, ?, ?)').bind(endpoint, s.hash, s.space),
    ]);
    return json({ ok: true });
  }
  if (path === 'subscribe' && req.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM subs WHERE token_hash = ?').bind(s.hash).run();
    return json({ ok: true });
  }
  if (path === 'due' && req.method === 'GET') {
    const { results } = await env.DB.prepare(`SELECT id, data->>'title' title, data->>'start' start, (SELECT data->>'remind' FROM items WHERE space = ?1 AND id = 'settings') voor FROM items
      WHERE space = ?1 AND remind BETWEEN ?2 AND ?3 AND deleted = 0`).bind(s.space, Date.now() - 6 * 60_000, Date.now() + 5_000).all();
    return json({ items: results });
  }
  return fail(404, 'Niet gevonden');
}

async function vapid(env: Env, aud: string, sub: string) {
  const jwk: JsonWebKey = JSON.parse(env.VAPID_JWK);
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = (o: object) => b64(new TextEncoder().encode(JSON.stringify(o)));
  const head = `${enc({ typ: 'JWT', alg: 'ES256' })}.${enc({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub })}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(head));
  return `vapid t=${head}.${b64(sig)}, k=${env.VAPID_PUBLIC}`;
}

/** Elke minuut: stuur een lege push naar apparaten met een herinnering. De app haalt zelf de tekst op. */
async function remind(env: Env, at: number) {
  const to = Math.floor(at / 60_000) * 60_000, from = to - 60_000;
  const { results } = await env.DB.prepare(`SELECT DISTINCT s.endpoint FROM items i JOIN subs s ON s.space = i.space
    WHERE i.remind > ? AND i.remind <= ? AND i.deleted = 0 LIMIT 45`).bind(from, to).all<{ endpoint: string }>();
  const auth = new Map<string, Promise<string>>();
  await Promise.all(results.map(async ({ endpoint }) => {
    const { origin } = new URL(endpoint);
    if (!auth.has(origin)) auth.set(origin, vapid(env, origin, 'https://blokje.damienhaast-dh.workers.dev'));
    try {
      const r = await fetch(endpoint, { method: 'POST', headers: { authorization: await auth.get(origin)!, ttl: '600', urgency: 'high', 'content-length': '0' } });
      if (r.status === 404 || r.status === 410) await env.DB.prepare('DELETE FROM subs WHERE endpoint = ?').bind(endpoint).run();
      else if (!r.ok) console.error(JSON.stringify({ message: 'push mislukt', status: r.status, dienst: origin }));
      await r.body?.cancel();
    } catch (e) { console.error(JSON.stringify({ message: 'push fout', dienst: origin, error: String(e) })); }
  }));
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname.replace(/^\/api\//, '');
    if (!url.pathname.startsWith('/api/')) return new Response('Niet gevonden', { status: 404, headers: { 'cache-control': 'no-store' } });
    try { return await api(req, env, path); } catch (e) {
      console.error(JSON.stringify({ message: 'api fout', path, error: e instanceof Error ? e.message : String(e) }));
      return fail(500, 'Er ging iets mis op de server');
    }
  },
  async scheduled(ctrl, env) { await remind(env, ctrl.scheduledTime); },
} satisfies ExportedHandler<Env>;
