// Small helpers for Web-standard (Request/Response) Vercel functions.
import { config } from './config.js';

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

export const error = (message, status = 400, extra = {}) => json({ error: message, ...extra }, status);

export async function readJson(request, limitBytes = 1_000_000) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > limitBytes) throw Object.assign(new Error('Request too large'), { status: 413 });
  const text = await request.text();
  if (text.length > limitBytes) throw Object.assign(new Error('Request too large'), { status: 413 });
  try { return text ? JSON.parse(text) : {}; } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}

// CSRF guard for state-changing admin requests: the session cookie is SameSite=Lax,
// and we additionally require a custom header that a cross-site form can't send.
export function isTrustedMutation(request) {
  return request.headers.get('x-requested-with') === 'sbs-admin';
}

export function corsHeaders(request) {
  const origin = request.headers.get('origin');
  const h = { 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
  if (origin && config.allowedOrigins.includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

// Wrap a handler so thrown errors become clean JSON responses.
export function handle(fn) {
  return async (request, ...rest) => {
    try { return await fn(request, ...rest); }
    catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error('[api]', e);
      return error(status >= 500 ? 'Something went wrong. Please try again.' : e.message, status);
    }
  };
}
