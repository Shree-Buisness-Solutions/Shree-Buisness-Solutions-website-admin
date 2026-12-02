// POST /api/logout → clears the session cookie
import { json, handle } from '../lib/http.js';
import { clearCookie } from '../lib/auth.js';

export const POST = handle(async (request) => json({ ok: true }, 200, { 'Set-Cookie': clearCookie(request) }));
export const GET = handle(async (request) =>
  new Response(null, { status: 302, headers: { Location: '/login', 'Set-Cookie': clearCookie(request) } }));
