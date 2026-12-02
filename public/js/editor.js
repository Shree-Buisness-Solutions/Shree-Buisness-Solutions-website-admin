import { $, $$, api, toast, confirmDialog, fmtDate, uploadImage, thumbUrl, loadMe } from './common.js';
import { renderMarkdown, readingMinutes } from './markdown.js';

const params = new URLSearchParams(location.search);
let originalSlug = params.get('slug') || null;
let status = 'draft';
let cover = null;
let slugTouched = !!originalSlug;
let dirty = false;
let saving = false;
let me = null;

const el = { title: $('#title'), slug: $('#slug'), excerpt: $('#excerpt'), body: $('#body'), alt: $('#alt') };
const DRAFT_KEY = () => 'sbs-draft:' + (originalSlug || 'new');

const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

/* ---------- state helpers ---------- */
function setStatus(s) {
  status = s;
  const live = s === 'published' && !!originalSlug;
  const pill = $('#statusPill'); pill.className = 'pill ' + (live ? 'published' : 'draft'); pill.textContent = live ? 'Published' : 'Draft';
  $('#publish').textContent = live ? 'Update' : 'Publish';
  $('#saveDraft').textContent = live ? 'Move to drafts' : 'Save draft';
}
function setCover(c) {
  cover = c;
  const img = $('#coverImg');
  if (c?.url) { img.src = thumbUrl(c.url, 800); img.classList.remove('hidden'); $('#dropTxt').classList.add('hidden'); $('#drop').classList.add('has-img'); $('#coverActions').classList.remove('hidden'); }
  else { img.classList.add('hidden'); img.removeAttribute('src'); $('#dropTxt').classList.remove('hidden'); $('#drop').classList.remove('has-img'); $('#coverActions').classList.add('hidden'); }
}
function markDirty() {
  dirty = true; $('#saveState').textContent = 'Unsaved changes';
  try { localStorage.setItem(DRAFT_KEY(), JSON.stringify(collect('draft'))); } catch {}
}
function updateCounts() {
  $('#exCount').textContent = el.excerpt.value.length;
  const words = el.body.value.trim() ? el.body.value.trim().split(/\s+/).length : 0;
  $('#wc').textContent = words + ' words';
  $('#rt').textContent = readingMinutes(el.body.value) + ' min';
}
function showErrors(fields = {}) {
  $$('[data-f]').forEach((f) => { const e = fields[f.dataset.f]; f.classList.toggle('has-err', !!e); const p = f.querySelector(':scope > .err'); if (p) { p.textContent = e || ''; p.classList.toggle('hidden', !e); } });
  const first = Object.keys(fields)[0]; if (first) $(`[data-f="${first}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function collect(st = status) {
  return { originalSlug, slug: el.slug.value.trim(), title: el.title.value, excerpt: el.excerpt.value, body: el.body.value, status: st, cover: cover ? { ...cover, alt: el.alt.value } : null };
}
function fill(p) {
  el.title.value = p.title || ''; el.slug.value = p.slug || ''; el.excerpt.value = p.excerpt || ''; el.body.value = p.body || '';
  el.alt.value = p.cover?.alt || ''; setCover(p.cover); setStatus(p.status || 'draft');
  $('#created').textContent = p.createdAt ? fmtDate(p.createdAt) : '–';
  $('#saved').textContent = p.updatedAt ? new Date(p.updatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not saved yet';
  updateCounts(); requestAnimationFrame(growTitle);
}
function updateLiveLink(p) {
  const a = $('#viewLive');
  if (p?.status === 'published' && me) { a.href = `${me.siteUrl}/blog/${p.slug}`; a.classList.remove('hidden'); } else a.classList.add('hidden');
}

/* ---------- save ---------- */
async function save(st) {
  if (saving) return; saving = true;
  const btn = st === 'published' ? $('#publish') : $('#saveDraft');
  const label = btn.textContent; btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Saving…';
  showErrors();
  try {
    const { post } = await api('/api/post', { method: 'POST', body: collect(st) });
    const wasNew = !originalSlug;
    try { localStorage.removeItem(DRAFT_KEY()); } catch {}
    originalSlug = post.slug; slugTouched = true;
    fill(post); updateLiveLink(post); dirty = false;
    $('#saveState').textContent = 'All changes saved';
    $('#dangerCard').classList.remove('hidden');
    history.replaceState(null, '', '/editor?slug=' + encodeURIComponent(post.slug));
    document.title = (post.title || 'Editor') + ' · SBS Admin';
    toast(st === 'published' ? (wasNew || label === 'Publish' ? 'Published. It\'s live on the website.' : 'Updated on the website.') : 'Draft saved');
  } catch (e) {
    if (e.data?.fields) showErrors(e.data.fields);
    toast(e.message, 'err', 4500);
  } finally { saving = false; btn.disabled = false; btn.textContent = label; setStatus(status); }
}

/* ---------- cover upload ---------- */
async function handleCover(file) {
  if (!file) return;
  const prog = $('#prog'); prog.style.width = '4%';
  try {
    const up = await uploadImage(file, (p) => (prog.style.width = Math.max(4, p * 100) + '%'));
    setCover({ ...up, alt: el.alt.value });
    if (!el.alt.value) el.alt.value = el.title.value;
    markDirty(); toast('Cover image uploaded');
  } catch (e) { toast(e.message, 'err', 4500); }
  finally { setTimeout(() => (prog.style.width = '0'), 400); }
}
$('#drop').addEventListener('click', () => $('#coverFile').click());
$('#drop').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#coverFile').click(); } });
$('#replaceCover').addEventListener('click', () => $('#coverFile').click());
$('#removeCover').addEventListener('click', () => { setCover(null); markDirty(); });
$('#coverFile').addEventListener('change', (e) => { handleCover(e.target.files[0]); e.target.value = ''; });
['dragenter', 'dragover'].forEach((t) => $('#drop').addEventListener(t, (e) => { e.preventDefault(); $('#drop').classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => $('#drop').addEventListener(t, (e) => { e.preventDefault(); $('#drop').classList.remove('over'); }));
$('#drop').addEventListener('drop', (e) => handleCover(e.dataTransfer.files[0]));

/* ---------- markdown toolbar ---------- */
function wrap(before, after = before, placeholder = 'text') {
  const t = el.body, s = t.selectionStart, e = t.selectionEnd, sel = t.value.slice(s, e) || placeholder;
  t.setRangeText(before + sel + after, s, e, 'end');
  t.setSelectionRange(s + before.length, s + before.length + sel.length); t.focus(); onBody();
}
function linePrefix(prefix, numbered = false) {
  const t = el.body, s = t.selectionStart, e = t.selectionEnd;
  const start = t.value.lastIndexOf('\n', s - 1) + 1;
  const block = t.value.slice(start, e) || '';
  const lines = block.split('\n').map((l, i) => (numbered ? `${i + 1}. ` : prefix) + l.replace(/^(#{1,4}\s|[-*]\s|\d+\.\s|>\s?)/, ''));
  t.setRangeText(lines.join('\n'), start, e, 'end'); t.focus(); onBody();
}
function insertBlock(text) {
  const t = el.body, s = t.selectionStart;
  const pre = s > 0 && t.value[s - 1] !== '\n' ? '\n\n' : (s > 1 && t.value[s - 2] !== '\n' ? '\n' : '');
  t.setRangeText(pre + text + '\n', s, t.selectionEnd, 'end'); t.focus(); onBody();
}
const ACTIONS = {
  h2: () => linePrefix('## '), h3: () => linePrefix('### '),
  bold: () => wrap('**'), italic: () => wrap('*'),
  link: () => { const url = prompt('Link address (https://…)', 'https://'); if (url && url !== 'https://') wrap('[', `](${url.trim()})`, 'link text'); },
  ul: () => linePrefix('- '), ol: () => linePrefix('', true), quote: () => linePrefix('> '),
  hr: () => insertBlock('---'),
  image: () => $('#inlineFile').click(),
};
$$('[data-md]').forEach((b) => b.addEventListener('click', () => ACTIONS[b.dataset.md]()));
$('#inlineFile').addEventListener('change', async (e) => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  const marker = `![Uploading ${file.name}…]()`; insertBlock(marker);
  try {
    const up = await uploadImage(file);
    const alt = (prompt('Short description of this image (optional)', '') || '').replace(/[\[\]]/g, '');
    el.body.value = el.body.value.replace(marker, `![${alt}](${up.url})`); onBody(); toast('Image added');
  } catch (err) { el.body.value = el.body.value.replace(marker + '\n', '').replace(marker, ''); onBody(); toast(err.message, 'err'); }
});
el.body.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); ACTIONS.bold(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') { e.preventDefault(); ACTIONS.italic(); }
});

/* ---------- write / preview ---------- */
$$('[data-tab]').forEach((b) => b.addEventListener('click', () => {
  const prev = b.dataset.tab === 'preview';
  $$('[data-tab]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  $('#preview').innerHTML = prev ? renderMarkdown(el.body.value) || '<p style="color:#8A949A">Nothing to preview yet.</p>' : '';
  $('#preview').classList.toggle('hidden', !prev); el.body.classList.toggle('hidden', prev);
}));

/* ---------- inputs ---------- */
function onBody() { updateCounts(); markDirty(); }
const growTitle = () => { el.title.style.height = 'auto'; el.title.style.height = el.title.scrollHeight + 'px'; };
el.title.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
el.title.addEventListener('input', () => { el.title.value = el.title.value.replace(/\n/g, ' '); growTitle(); if (!slugTouched) el.slug.value = slugify(el.title.value); markDirty(); });
el.slug.addEventListener('input', () => { slugTouched = true; markDirty(); });
el.slug.addEventListener('blur', () => { el.slug.value = slugify(el.slug.value || el.title.value); });
el.excerpt.addEventListener('input', () => { updateCounts(); markDirty(); });
el.body.addEventListener('input', onBody);
el.alt.addEventListener('input', markDirty);

$('#saveDraft').addEventListener('click', () => save('draft'));
$('#publish').addEventListener('click', () => save('published'));
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(status); } });
$('#form').addEventListener('submit', (e) => e.preventDefault());
addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

$('#delete').addEventListener('click', async () => {
  if (!(await confirmDialog('Delete this post?', 'It will be removed from the website and its cover image deleted. This can\'t be undone.'))) return;
  try { await api('/api/post?slug=' + encodeURIComponent(originalSlug), { method: 'DELETE' }); dirty = false; sessionStorage.setItem('flash', 'Post deleted'); location.href = '/'; }
  catch (err) { toast(err.message, 'err'); }
});

/* ---------- init ---------- */
me = await loadMe();
$('#slugBase').textContent = me.siteUrl.replace(/^https?:\/\//, '') + '/blog/';
if (originalSlug) {
  try {
    const { post } = await api('/api/post?slug=' + encodeURIComponent(originalSlug));
    fill(post); updateLiveLink(post); $('#dangerCard').classList.remove('hidden');
    document.title = post.title + ' · SBS Admin'; $('#saveState').textContent = 'All changes saved';
  } catch (e) { toast(e.message, 'err', 5000); }
} else {
  setStatus('draft');
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_KEY()) || 'null');
    if (saved && (saved.title || saved.body)) { fill({ ...saved, status: 'draft' }); $('#saveState').textContent = 'Restored your unsaved draft'; }
  } catch {}
  el.title.focus();
}
updateCounts();
