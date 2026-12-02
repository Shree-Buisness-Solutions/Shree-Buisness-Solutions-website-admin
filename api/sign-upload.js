// POST /api/sign-upload → signed parameters so the browser can upload an image
// directly to Cloudinary (keeps the API secret on the server, no size limits from Vercel).
import { json, error, handle, isTrustedMutation } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { store } from '../lib/store.js';

export const POST = handle(async (request) => {
  const deny = requireAuth(request); if (deny) return deny;
  if (!isTrustedMutation(request)) return error('Bad request', 400);
  const s = await store();
  return json(s.imageUploadParams());
});
