// GET /api/posts → all posts incl. drafts (admin only)
import { json, handle } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { listPosts } from '../lib/posts.js';

export const GET = handle(async (request) => {
  const deny = requireAuth(request); if (deny) return deny;
  return json({ posts: await listPosts({ includeDrafts: true }) });
});
