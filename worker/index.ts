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

async function api(req: Request, env: Env, path: string): Promise<Response> {
  const ip = req.headers.get('cf-connecting-ip') ?? 'lokaal';
  const strict = path === 'space' || path === 'join';
  const { success } = await (strict ? env.STRICT : env.NORMAAL).limit({ key: `${strict ? path : 'api'}:${ip}` });
  if (!success) return fail(429, 'Even wachten, te veel pogingen');

  if (path === 'push-key' && req.method === 'GET') return json({ key: env.VAPID_PUBLIC });

  if (path === 'space' && req.method === 'POST') {
    const id = crypto.randomUUID(), t = token(), now = Date.now();
    const made = await env.DB.prepare('INSERT INTO spaces (id, created) SELECT ?1, ?2 WHERE (SELECT count(*) FROM spaces) < ?3').bind(id, now, Number(env.MAX_SPACES)).run();
    if (!made.meta.changes) return fail(403, 'Er kunnen geen nieuwe omgevingen meer bij');
    await env.DB.prepare('INSERT INTO devices VALUES (?, ?, ?)').bind(await hash(t), id, now).run();
    return json({ token: t });
  }
  if (path === 'join' && req.method === 'POST') {
    const code = String((await body(req))?.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 8) return fail(400, 'Een code heeft acht tekens');
    const row = await env.DB.prepare('DELETE FROM pairs WHERE code_hash = ? AND expires > ? RETURNING space').bind(await hash(code), Date.now()).first<{ space: string }>();
    if (!row) return fail(404, 'Deze code klopt niet of is verlopen');
    const t = token();
    await env.DB.prepare('INSERT INTO devices VALUES (?, ?, ?)').bind(await hash(t), row.space, Date.now()).run();
    return json({ token: t });
  }

  const s = await session(req, env);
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
    const { results } = await env.DB.prepare(`SELECT id, data->>'title' title, data->>'start' start, data->>'remind' voor FROM items
      WHERE space = ? AND remind BETWEEN ? AND ? AND deleted = 0`).bind(s.space, Date.now() - 6 * 60_000, Date.now() + 5_000).all();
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
