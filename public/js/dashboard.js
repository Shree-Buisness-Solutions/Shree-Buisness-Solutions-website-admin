import { $, $$, api, toast, confirmDialog, fmtDate, esc, thumbUrl, loadMe, ICON } from './common.js';

let posts = [], filter = 'all', me = null;

function render() {
  const q = $('#q').value.trim().toLowerCase();
  const list = $('#list');
  const shown = posts.filter((p) => (filter === 'all' || p.status === filter) && (!q || (p.title + ' ' + (p.excerpt || '')).toLowerCase().includes(q)));
  $('#sTotal').textContent = posts.length;
  $('#sPub').textContent = posts.filter((p) => p.status === 'published').length;
  $('#sDraft').textContent = posts.filter((p) => p.status === 'draft').length;

  if (!posts.length) {
    list.innerHTML = `<div class="empty">
      <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 8h26l10 10v38H14z"/><path d="M40 8v10h10M22 30h20M22 38h20M22 46h12"/></svg>
      <h3>No posts yet</h3><p>Write your first article: a project story, a waterproofing tip or a flooring guide.</p>
      <a class="btn btn-accent" href="/editor">${ICON.plus}Write the first post</a></div>`;
    return;
  }
  if (!shown.length) { list.innerHTML = `<div class="empty"><h3>Nothing matches</h3><p>Try a different search or filter.</p></div>`; return; }

  list.innerHTML = shown.map((p) => {
    const thumb = p.cover?.url ? `style="background-image:url('${esc(thumbUrl(p.cover.url, 240))}')"` : '';
    const date = p.status === 'published' ? 'Published ' + fmtDate(p.publishedAt) : 'Edited ' + fmtDate(p.updatedAt);
    return `<article class="row">
      <a class="thumb" href="/editor?slug=${encodeURIComponent(p.slug)}" ${thumb} aria-hidden="true" tabindex="-1">${p.cover?.url ? '' : ICON.img}</a>
      <div>
        <h3><a href="/editor?slug=${encodeURIComponent(p.slug)}">${esc(p.title || 'Untitled')}</a></h3>
        <p>${esc(p.excerpt || 'No description yet.')}</p>
        <div class="meta"><span class="pill ${p.status}">${p.status === 'published' ? 'Published' : 'Draft'}</span><span>${date}</span><span>· ${p.readingMinutes || 1} min read</span></div>
      </div>
      <div class="actions">
        ${p.status === 'published' ? `<a class="icon-btn" title="View on website" aria-label="View on website" target="_blank" rel="noopener" href="${esc(me.siteUrl)}/blog/${encodeURIComponent(p.slug)}">${ICON.ext}</a>` : ''}
        <a class="btn btn-ghost btn-sm" href="/editor?slug=${encodeURIComponent(p.slug)}">${ICON.edit}Edit</a>
        <button class="icon-btn" data-del="${esc(p.slug)}" title="Delete" aria-label="Delete ${esc(p.title)}">${ICON.trash}</button>
      </div>
    </article>`;
  }).join('');
}

async function load() {
  try { posts = (await api('/api/posts')).posts; render(); }
  catch (e) { $('#list').innerHTML = `<div class="empty"><h3>Couldn't load posts</h3><p>${esc(e.message)}</p><button class="btn btn-ghost" id="retry">Try again</button></div>`; $('#retry')?.addEventListener('click', load); }
}

$('#q').addEventListener('input', render);
$$('.seg button').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f; $$('.seg button').forEach((x) => x.setAttribute('aria-pressed', x === b)); render(); }));
$('#list').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-del]'); if (!btn) return;
  const p = posts.find((x) => x.slug === btn.dataset.del);
  if (!(await confirmDialog('Delete this post?', `"${p?.title}" will be removed from the website and its cover image deleted. This can't be undone.`))) return;
  btn.disabled = true;
  try { await api('/api/post?slug=' + encodeURIComponent(btn.dataset.del), { method: 'DELETE' }); posts = posts.filter((x) => x.slug !== btn.dataset.del); render(); toast('Post deleted'); }
  catch (err) { toast(err.message, 'err'); btn.disabled = false; }
});

const flash = sessionStorage.getItem('flash'); if (flash) { toast(flash); sessionStorage.removeItem('flash'); }
me = await loadMe();
load();
