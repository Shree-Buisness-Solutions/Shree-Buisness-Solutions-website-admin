// GET /api/me → who is logged in (401 if not)
import { json, handle } from '../lib/http.js';
import { requireAuth, getSession } from '../lib/auth.js';
import { config } from '../lib/config.js';

export const GET = handle(async (request) => {
  const deny = requireAuth(request); if (deny) return deny;
  return json({ user: getSession(request).u, storage: config.storage, siteUrl: config.publicSiteUrl });
});
