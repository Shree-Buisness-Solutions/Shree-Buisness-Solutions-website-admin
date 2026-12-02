// POST /api/login  { username, password }  → sets the session cookie
import { config, missingConfig } from '../lib/config.js';
import { json, error, readJson, handle, isTrustedMutation } from '../lib/http.js';
import { createToken, sessionCookie, safeEqual, throttle, resetThrottle } from '../lib/auth.js';

export const POST = handle(async (request) => {
  if (!isTrustedMutation(request)) return error('Bad request', 400);
  const miss = missingConfig();
  if (miss.length) return error('Server is not configured: missing ' + miss.join(', '), 500);

  const ip = (request.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
  if (throttle(ip)) return error('Too many attempts. Wait 15 minutes and try again.', 429);

  const { username = '', password = '' } = await readJson(request, 10_000);
  const ok = safeEqual(username.trim().toLowerCase(), config.admin.username.toLowerCase()) & safeEqual(password, config.admin.password);
  if (!ok) {
    await new Promise((r) => setTimeout(r, 700));
    return error('Wrong username or password.', 401);
  }
  resetThrottle(ip);
  const { token, exp } = createToken(config.admin.username);
  return json({ ok: true, user: config.admin.username }, 200, { 'Set-Cookie': sessionCookie(request, token, exp) });
});
