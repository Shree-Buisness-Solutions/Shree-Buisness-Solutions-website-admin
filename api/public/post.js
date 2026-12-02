// PUBLIC  GET /api/public/post?slug=... → one published post with rendered HTML
import { json, error, handle, corsHeaders } from '../../lib/http.js';
import { getPost, toPublic, listPosts } from '../../lib/posts.js';

const CACHE = 'public, max-age=0, s-maxage=120, stale-while-revalidate=86400';

export const OPTIONS = (request) => new Response(null, { status: 204, headers: corsHeaders(request) });

export const GET = handle(async (request) => {
  const slug = new URL(request.url).searchParams.get('slug') || '';
  const post = await getPost(slug);
  if (!post) return json({ error: 'Not found' }, 404, { ...corsHeaders(request), 'Cache-Control': 'public, s-maxage=30' });
  const others = (await listPosts()).filter((p) => p.slug !== slug).slice(0, 3);
  return json({ post: toPublic(post), related: others }, 200, { ...corsHeaders(request), 'Cache-Control': CACHE });
});
