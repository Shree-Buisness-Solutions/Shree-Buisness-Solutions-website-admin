// Admin CRUD for a single post.
//   GET    /api/post?slug=...     → full post (incl. drafts)
//   POST   /api/post              → create / update  { originalSlug?, slug?, title, excerpt, body, cover, status }
//   DELETE /api/post?slug=...     → delete post and its cover image
import { json, error, readJson, handle, isTrustedMutation } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { getPost, savePost, deletePost } from '../lib/posts.js';

const slugOf = (request) => new URL(request.url).searchParams.get('slug') || '';

export const GET = handle(async (request) => {
  const deny = requireAuth(request); if (deny) return deny;
  const post = await getPost(slugOf(request), { includeDrafts: true });
  return post ? json({ post }) : error('Post not found', 404);
});

export const POST = handle(async (request) => {
  const deny = requireAuth(request); if (deny) return deny;
  if (!isTrustedMutation(request)) return error('Bad request', 400);
  try {
    const post = await savePost(await readJson(request, 400_000));
    return json({ post });
  } catch (e) {
    if (e.status === 422) return error(e.message, 422, { fields: e.fields });
    throw e;
  }
});

export const DELETE = handle(async (request) => {
  const deny = requireAuth(request); if (deny) return deny;
  if (!isTrustedMutation(request)) return error('Bad request', 400);
  const slug = slugOf(request);
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return error('Invalid slug', 400);
  return json(await deletePost(slug));
});
