// PUBLIC  GET /api/public/posts?limit=12 → published post summaries (used by the main website)
import { json, handle, corsHeaders } from '../../lib/http.js';
import { listPosts } from '../../lib/posts.js';

const CACHE = 'public, max-age=0, s-maxage=120, stale-while-revalidate=86400';

export const OPTIONS = (request) => new Response(null, { status: 204, headers: corsHeaders(request) });

export const GET = handle(async (request) => {
  const limit = Math.min(50, Math.max(1, Number(new URL(request.url).searchParams.get('limit')) || 50));
  const posts = (await listPosts()).slice(0, limit);
  return json({ posts }, 200, { ...corsHeaders(request), 'Cache-Control': CACHE });
});
