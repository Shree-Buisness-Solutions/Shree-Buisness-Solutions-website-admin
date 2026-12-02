// Session auth: a signed, HttpOnly cookie. No database needed.
// Token = base64url(payload) + "." + base64url(HMAC-SHA256(payload, SESSION_SECRET))
import { createHmac, timingSafeEqual } from 'node:crypto';
import { config, missingConfig } from './config.js';
import { error } from './http.js';

export const COOKIE = 'sbs_admin';
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const sign = (data) => createHmac('sha256', config.admin.sessionSecret).update(data).digest();

export function createToken(username) {
  const exp = Date.now() + config.admin.sessionDays * 864e5;
  const payload = b64u(JSON.stringify({ u: username, exp }));
  return { token: `${payload}.${b64u(sign(payload))}`, exp };
}

export function verifyToken(token) {
  if (!token || !config.admin.sessionSecret) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!data.exp || data.exp < Date.now()) return null;
    if (data.u !== config.admin.username) return null; // username changed → old sessions invalid
    return data;
  } catch { return null; }
}

// Constant-time string compare (hash both so lengths match).
export function safeEqual(a, b) {
  const k = 'cmp';
  const ha = createHmac('sha256', k).update(String(a)).digest();
  const hb = createHmac('sha256', k).update(String(b)).digest();
  return timingSafeEqual(ha, hb);
}

export function getCookie(request, name) {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

function isLocal(request) {
  try { const h = new URL(request.url).hostname; return h === 'localhost' || h === '127.0.0.1'; } catch { return false; }
}

export function sessionCookie(request, token, exp) {
  const secure = isLocal(request) ? '' : '; Secure';
  const maxAge = Math.floor((exp - Date.now()) / 1000);
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function clearCookie(request) {
  const secure = isLocal(request) ? '' : '; Secure';
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export function getSession(request) {
  return verifyToken(getCookie(request, COOKIE));
}

// Returns an error Response if not authorised, otherwise null.
export function requireAuth(request) {
  const miss = missingConfig();
  if (miss.length) return error('Server is not configured: missing ' + miss.join(', '), 500);
  if (!getSession(request)) return error('Please log in.', 401);
  return null;
}

// Very small in-memory login throttle (per warm function instance).
const attempts = new Map();
export function throttle(key) {
  const now = Date.now();
  const rec = attempts.get(key) || { n: 0, t: now };
  if (now - rec.t > 15 * 60e3) { rec.n = 0; rec.t = now; }
  rec.n++;
  attempts.set(key, rec);
  return rec.n > 10; // more than 10 tries / 15 min
}
export function resetThrottle(key) { attempts.delete(key); }
