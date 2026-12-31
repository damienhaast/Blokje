// Maakt een sleutelpaar voor pushmeldingen. De publieke helft komt op het scherm, de geheime in .dev.vars.
import { writeFileSync, existsSync } from 'node:fs';
if (existsSync('.dev.vars')) { console.error('.dev.vars bestaat al'); process.exit(1); }
const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', k.privateKey);
writeFileSync('.dev.vars', `VAPID_JWK='${JSON.stringify({ kty, crv, x, y, d })}'\n`);
console.log(Buffer.from(await crypto.subtle.exportKey('raw', k.publicKey)).toString('base64url'));
