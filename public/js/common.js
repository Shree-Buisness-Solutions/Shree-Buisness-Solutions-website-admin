// Shared helpers for the admin UI.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { 'X-Requested-With': 'sbs-admin', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch {}
  if (res.status === 401 && !path.includes('/api/login')) {
    location.href = '/login?next=' + encodeURIComponent(location.pathname + location.search);
    throw new Error('Session expired');
  }
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status, data });
  return data;
}

export function toast(msg, type = 'ok', ms = 3200) {
  let box = $('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg; box.appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, ms);
}

export function confirmDialog(title, text, okLabel = 'Delete') {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.innerHTML = `<h3></h3><p></p><div class="row-btns"><button class="btn btn-ghost" value="no">Cancel</button><button class="btn btn-primary" value="yes" style="background:var(--danger)"></button></div>`;
    d.querySelector('h3').textContent = title; d.querySelector('p').textContent = text; d.querySelector('[value=yes]').textContent = okLabel;
    d.addEventListener('click', (e) => { const v = e.target.closest('button')?.value; if (v) { d.close(); resolve(v === 'yes'); } });
    d.addEventListener('cancel', () => resolve(false));
    d.addEventListener('close', () => d.remove());
    document.body.appendChild(d); d.showModal();
  });
}

export const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function thumbUrl(url, w = 480) {
  if (!url) return '';
  return /res\.cloudinary\.com\/.+\/image\/upload\//.test(url) ? url.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_fill,g_auto,w_${w},h_${Math.round(w * 0.625)}/`) : url;
}

export async function loadMe() {
  const me = await api('/api/me');
  const a = $('#avatar'); if (a) a.textContent = (me.user || 'A')[0];
  const n = $('#username'); if (n) n.textContent = me.user;
  $$('[data-site]').forEach((el) => { el.href = me.siteUrl + (el.dataset.site || ''); });
  $('#logout')?.addEventListener('click', async () => { await api('/api/logout', { method: 'POST' }).catch(() => {}); location.href = '/login'; });
  return me;
}

// Shrink very large photos in the browser before upload (faster, stays under Cloudinary's 10 MB free limit).
export async function prepareImage(file, maxDim = 2400) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size < 4 * 1024 * 1024) return file;
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88));
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
}

// Upload an image (Cloudinary signed upload, or local dev storage). Reports progress 0..1.
export async function uploadImage(file, onProgress = () => {}) {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file (JPG, PNG or WebP).');
  if (file.size > 25 * 1024 * 1024) throw new Error('That image is over 25 MB. Please use a smaller one.');
  const ready = await prepareImage(file);
  const sig = await api('/api/sign-upload', { method: 'POST' });
  const fd = new FormData();
  Object.entries(sig.fields || {}).forEach(([k, v]) => fd.append(k, v));
  fd.append('file', ready);
  const data = await new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', sig.url);
    if (sig.mode === 'local') x.setRequestHeader('X-Requested-With', 'sbs-admin');
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch {} x.status < 300 ? resolve(j) : reject(new Error(j.error?.message || j.error || 'Upload failed')); };
    x.onerror = () => reject(new Error('Upload failed. Check your connection.'));
    x.send(fd);
  });
  let { width, height } = data;
  if (!width) { const b = await createImageBitmap(ready).catch(() => null); if (b) { width = b.width; height = b.height; } }
  return { url: data.secure_url, publicId: data.public_id, width, height };
}

export const ICON = {
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg>',
  img: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
};
