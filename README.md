# Shree Building Solutions — Blog Admin

Admin dashboard for publishing blog posts to **shreebuildingsolutions.in/blog**.
Runs at **admin.shreebuildingsolutions.in** on Vercel.

- Login-protected dashboard (signed, HttpOnly session cookie)
- Write posts: title, short description, cover image, formatted body with live preview
- Publish, save as draft, edit, delete
- Images **and** post data are stored in **Cloudinary**, so there's no database to run
- Public read-only API that the main website uses to show the blog

No framework, no `npm install`. Plain HTML/CSS/JS plus Vercel serverless functions.

---

## Run locally

Requires **Node.js 20+**.

```bash
copy env.local.txt .env.local      # macOS/Linux: cp env.local.txt .env.local
npm run dev
```

`env.local.txt` is a ready-made local config (local storage, a generated login password; see `ADMIN_PASSWORD` inside).
It's git-ignored. For Cloudinary or production values, start from `.env.example` instead.

Open **http://localhost:3001** and sign in with `ADMIN_USERNAME` / `ADMIN_PASSWORD`.

### Test without Cloudinary

Set `STORAGE_DRIVER=local` in `.env`. Posts are saved to `./.data/` and images to `./.data/uploads/`
(both git-ignored). Switch to `STORAGE_DRIVER=cloudinary` once you add your Cloudinary keys.

### See the blog on the main website locally

Run both apps at the same time:

| Terminal 1 (this repo) | Terminal 2 (main website repo) |
|---|---|
| `npm run dev` → http://localhost:3001 | `npm run dev` → http://localhost:3000 |

Then open http://localhost:3000/blog. The main site's dev server forwards `/api/blog/*` to this app.

---

## Environment variables

| Variable | Example | Notes |
|---|---|---|
| `ADMIN_USERNAME` | `admin` | Login name (not case-sensitive) |
| `ADMIN_PASSWORD` | a strong password | Login password |
| `SESSION_SECRET` | 64 random hex chars | Signs the login cookie. Changing it logs everyone out. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `SESSION_DAYS` | `7` | How long a login lasts |
| `STORAGE_DRIVER` | `cloudinary` | `cloudinary` on Vercel, `local` for offline testing |
| `CLOUDINARY_CLOUD_NAME` | `dxxxxxxx` | Cloudinary → Dashboard |
| `CLOUDINARY_API_KEY` | `1234…` | Cloudinary → Settings → API Keys |
| `CLOUDINARY_API_SECRET` | `abcd…` | Keep secret: server only |
| `CLOUDINARY_FOLDER` | `sbs-blog` | Everything goes under this folder |
| `PUBLIC_SITE_URL` | `https://shreebuildingsolutions.in` | Used for "View live" links |
| `ALLOWED_ORIGINS` | `https://shreebuildingsolutions.in,https://www.shreebuildingsolutions.in` | Sites allowed to call the public API from a browser |

---

## Deploy on Vercel

1. Vercel → **Add New → Project** → import this repo.
2. Framework preset: **Other**. Leave Build and Install commands empty (`vercel.json` already sets the output directory to `public`).
3. **Settings → Environment Variables**: add everything from the table above with `STORAGE_DRIVER=cloudinary`.
4. Deploy.
5. **Settings → Domains** → add `admin.shreebuildingsolutions.in`. At your domain registrar, add the CNAME record Vercel shows (usually `admin` → `cname.vercel-dns.com`).

The main website's `vercel.json` forwards `/api/blog/*` to `https://admin.shreebuildingsolutions.in/api/public/*`.
If you use a different admin domain, update that rewrite in the website repo.

---

## How it works

```
public/                 static files (served as-is)
  login.html            sign-in page
  css/admin.css
  js/common.js          API helper, uploads, toasts
  js/dashboard.js       posts list
  js/editor.js          post editor
  js/markdown.js        safe formatter (used by preview AND public API)
views/                  pages only served to signed-in users (via api/page.js)
  dashboard.html  editor.html
api/                    Vercel functions
  login.js logout.js me.js
  posts.js              GET all posts incl. drafts            (admin)
  post.js               GET / POST (save) / DELETE one post   (admin)
  sign-upload.js        signed params for browser → Cloudinary image upload (admin)
  page.js               login gate for the dashboard/editor pages
  public/posts.js       GET published posts   (public, cached, used by the website)
  public/post.js        GET one published post with HTML (public, cached)
lib/                    config, auth, Cloudinary client, storage, post model
scripts/dev.mjs         local server that mirrors Vercel routing
```

**Storage in Cloudinary** (under `CLOUDINARY_FOLDER`):

- `images/…`: cover and inline images (uploaded straight from the browser with a server signature)
- `data/posts-index.json`: list of all posts (title, description, cover, status, dates)
- `data/posts/<slug>.json`: each full post

**Security:** the dashboard pages and every write API need a valid session cookie (HttpOnly, Secure, SameSite=Lax,
signed with `SESSION_SECRET`). Write requests also need an `X-Requested-With` header (CSRF guard). Logins are rate-limited.
The Cloudinary secret never reaches the browser. The admin site is marked `noindex`.

**Caching:** the public API is cached at Vercel's edge for 2 minutes, so a newly published post shows on the website within about 2 minutes.

### Writing posts

The body uses simple formatting (the toolbar buttons insert it for you):

```
## Heading            ### Sub-heading
**bold**  *italic*    [link text](https://…)
- bullet list         1. numbered list
> quote               ---  (divider)
![image description](image-url)   ← the Image button uploads and inserts this
```

Ctrl/Cmd + S saves. Unsaved new posts are kept in the browser, so nothing is lost if the tab closes.
