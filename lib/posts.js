// Blog post model and persistence.
// Storage layout (Cloudinary raw files, or ./.data locally):
//   data/posts-index.json   → array of post summaries (no body), newest first
//   data/posts/<slug>.json  → full post
import { store } from './store.js';
import { renderMarkdown, readingMinutes } from '../public/js/markdown.js';

const INDEX = 'posts-index';
const postKey = (slug) => `posts/${slug}`;

export function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'post';
}

const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function validate(input) {
  const title = clean(input.title, 140);
  const excerpt = clean(input.excerpt, 300);
  const body = String(input.body ?? '').replace(/\r\n/g, '\n').slice(0, 100_000);
  const status = input.status === 'draft' ? 'draft' : 'published';
  const errors = {};
  if (title.length < 3) errors.title = 'Add a title (at least 3 characters).';
  if (status === 'published') {
    if (excerpt.length < 10) errors.excerpt = 'Add a short description (at least 10 characters).';
    if (body.trim().length < 20) errors.body = 'Write the article body before publishing.';
  }
  let cover = null;
  if (input.cover && typeof input.cover === 'object' && /^https?:\/\/|^\//.test(input.cover.url || '')) {
    cover = {
      url: String(input.cover.url),
      publicId: input.cover.publicId ? String(input.cover.publicId) : null,
      width: Number(input.cover.width) || null,
      height: Number(input.cover.height) || null,
      alt: clean(input.cover.alt || title, 200),
    };
  }
  if (status === 'published' && !cover) errors.cover = 'Add a cover image before publishing.';
  return { data: { title, excerpt, body, status, cover }, errors };
}

const summary = (p) => ({
  slug: p.slug, title: p.title, excerpt: p.excerpt, cover: p.cover, status: p.status,
  createdAt: p.createdAt, updatedAt: p.updatedAt, publishedAt: p.publishedAt, readingMinutes: p.readingMinutes,
});

const sortIndex = (list) => list.sort((a, b) => (b.publishedAt || b.createdAt || '').localeCompare(a.publishedAt || a.createdAt || ''));

export async function listPosts({ includeDrafts = false } = {}) {
  const s = await store();
  const list = (await s.readRawJson(INDEX)) || [];
  return sortIndex(includeDrafts ? list : list.filter((p) => p.status === 'published'));
}

export async function getPost(slug, { includeDrafts = false } = {}) {
  if (!/^[a-z0-9-]{1,80}$/.test(slug || '')) return null;
  const s = await store();
  const post = await s.readRawJson(postKey(slug));
  if (!post || (!includeDrafts && post.status !== 'published')) return null;
  return post;
}

export async function savePost(input) {
  const { data, errors } = validate(input);
  if (Object.keys(errors).length) throw Object.assign(new Error('Please fix the highlighted fields.'), { status: 422, fields: errors });

  const s = await store();
  const index = (await s.readRawJson(INDEX)) || [];
  const now = new Date().toISOString();
  const originalSlug = input.originalSlug && /^[a-z0-9-]{1,80}$/.test(input.originalSlug) ? input.originalSlug : null;
  const existing = originalSlug ? await s.readRawJson(postKey(originalSlug)) : null;

  // Pick a unique slug (requested slug, else from the title).
  let slug = slugify(input.slug || data.title);
  const taken = new Set(index.map((p) => p.slug).filter((x) => x !== originalSlug));
  if (taken.has(slug)) { let n = 2; while (taken.has(`${slug}-${n}`)) n++; slug = `${slug}-${n}`; }

  const post = {
    ...data,
    slug,
    readingMinutes: readingMinutes(data.body),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    publishedAt: data.status === 'published' ? (existing?.publishedAt || now) : (existing?.publishedAt || null),
  };

  await s.writeRawJson(postKey(slug), post);
  if (existing && originalSlug !== slug) await s.deleteRaw(postKey(originalSlug));
  if (existing?.cover?.publicId && existing.cover.publicId !== post.cover?.publicId) await s.deleteImage(existing.cover.publicId);

  const next = index.filter((p) => p.slug !== originalSlug && p.slug !== slug);
  next.push(summary(post));
  await s.writeRawJson(INDEX, sortIndex(next));
  return post;
}

export async function deletePost(slug) {
  const s = await store();
  const post = await s.readRawJson(postKey(slug));
  const index = (await s.readRawJson(INDEX)) || [];
  await s.writeRawJson(INDEX, index.filter((p) => p.slug !== slug));
  await s.deleteRaw(postKey(slug));
  if (post?.cover?.publicId) await s.deleteImage(post.cover.publicId);
  return { deleted: slug };
}

export function toPublic(post) {
  return { ...summary(post), html: renderMarkdown(post.body) };
}
