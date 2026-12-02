// Serves the dashboard/editor HTML only to logged-in users (server-side login gate).
// Not logged in → redirect to /login.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getSession } from '../lib/auth.js';

const PAGES = { dashboard: 'dashboard.html', editor: 'editor.html' };

export async function GET(request) {
  const url = new URL(request.url);
  const name = url.searchParams.get('name') || 'dashboard';
  if (!getSession(request)) {
    const next = name === 'editor' ? '/editor' + (url.searchParams.get('slug') ? '?slug=' + encodeURIComponent(url.searchParams.get('slug')) : '') : '/';
    return new Response(null, { status: 302, headers: { Location: '/login?next=' + encodeURIComponent(next), 'Cache-Control': 'no-store' } });
  }
  const file = PAGES[name] || PAGES.dashboard;
  const html = await readFile(join(process.cwd(), 'views', file), 'utf8');
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY' } });
}
