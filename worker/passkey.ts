// Controle van een passkey (WebAuthn) met alleen Web Crypto.
const ALG: Record<string, { name: string; namedCurve?: string; hash?: string }> = {
  '-7': { name: 'ECDSA', namedCurve: 'P-256' },
  '-257': { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
};
export const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const sha = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
const load = (spki: string, alg: number) => crypto.subtle.importKey('spki', bytes(spki), ALG[alg], false, ['verify']);
export const usable = async (spki: string, alg: number) => { if (!Object.hasOwn(ALG, String(alg))) return false; try { await load(spki, alg); return true; } catch { return false; } };

/** Hoort dit antwoord bij deze site, en is de gebruiker echt herkend? Gooit een fout als iets niet klopt. */
export async function readAnswer(clientData: string, authData: string, type: string, url: URL) {
  const c = JSON.parse(new TextDecoder().decode(bytes(clientData))) as Record<string, unknown>, a = bytes(authData);
  if (c.type !== type || c.origin !== url.origin || c.crossOrigin === true || typeof c.challenge !== 'string') return null;
  const rp = await sha(new TextEncoder().encode(url.hostname));
  if (a.length < 37 || !rp.every((x, i) => x === a[i])) return null;
  if ((a[32] & 5) !== 5) return null; // aanwezig én herkend met vinger, gezicht of pincode
  return { challenge: c.challenge, counter: new DataView(a.buffer).getUint32(33) };
}
/** ECDSA-handtekeningen komen als DER binnen; Web Crypto wil r en s achter elkaar. */
function derToRaw(d: Uint8Array) {
  const out = new Uint8Array(64); let i = 2;
  if (d[0] !== 0x30 || d[1] !== d.length - 2) throw new Error('der');
  for (const end of [32, 64]) {
    if (d[i] !== 2) throw new Error('der');
    let n = d[i + 1], from = i + 2; i = from + n;
    while (n > 32 && d[from] === 0) { from++; n--; }
    if (n > 32 || i > d.length) throw new Error('der');
    out.set(d.subarray(from, from + n), end - n);
  }
  return out;
}
export async function verify(clientData: string, authData: string, signature: string, key: { spki: string; alg: number }) {
  const a = bytes(authData), h = await sha(bytes(clientData)), data = new Uint8Array(a.length + 32), sig = bytes(signature);
  data.set(a); data.set(h, a.length);
  return crypto.subtle.verify(key.alg === -7 ? { name: 'ECDSA', hash: 'SHA-256' } : ALG[key.alg], await load(key.spki, key.alg), key.alg === -7 ? derToRaw(sig) : sig, data);
}
