// Tiny, safe Markdown renderer shared by the editor preview and the public API.
// Everything is HTML-escaped first; only the formatting below is turned into tags.
// Supported: # ## ### headings, **bold**, *italic*, `code`, [link](url), ![image](url),
// - / * bullet lists, 1. numbered lists, > quotes, --- divider, paragraphs, line breaks.

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function safeUrl(u) {
  const url = u.trim().replace(/&amp;/g, '&');
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(url)) return esc(url);
  return '#';
}

// Cloudinary delivery: auto format/quality and a sensible width for inline images.
export function cldUrl(url, width) {
  if (!/res\.cloudinary\.com\/.+\/image\/upload\//.test(url)) return url;
  return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_limit,w_${width}/`);
}

function inline(s) {
  // s is already escaped
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, alt, url, title) => {
    const src = safeUrl(url);
    const big = src.startsWith('https://res.cloudinary.com') ? cldUrl(src, 1400) : src;
    return `<figure><img src="${big}" alt="${alt}" loading="lazy">${alt || title ? `<figcaption>${title || alt}</figcaption>` : ''}</figure>`;
  });
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, url) => {
    const href = safeUrl(url);
    const ext = /^https?:/i.test(href) ? ' target="_blank" rel="noopener"' : '';
    return `<a href="${href}"${ext}>${text}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/__([^_]+)__/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>').replace(/(^|[^\w])_([^_\n]+)_(?=[^\w]|$)/g, '$1<em>$2</em>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
  return s;
}

export function renderMarkdown(md = '') {
  const lines = esc(String(md).replace(/\r\n/g, '\n')).split('\n');
  const out = [];
  let para = [], list = null, quote = [];
  const flushPara = () => { if (para.length) { out.push(`<p>${inline(para.join('<br>'))}</p>`); para = []; } };
  const flushList = () => { if (list) { out.push(`<${list.type}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.type}>`); list = null; } };
  const flushQuote = () => { if (quote.length) { out.push(`<blockquote>${renderMarkdownEscaped(quote)}</blockquote>`); quote = []; } };
  const flushAll = () => { flushPara(); flushList(); flushQuote(); };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    let m;
    if (/^&gt;\s?/.test(line)) { flushPara(); flushList(); quote.push(line.replace(/^&gt;\s?/, '')); continue; }
    if (quote.length) flushQuote();
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if ((m = line.match(/^(#{1,4})\s+(.+)$/))) {
      flushAll();
      const lvl = Math.min(4, Math.max(2, m[1].length)); // # and ## → h2 (page has its own h1), ### → h3
      out.push(`<h${lvl}>${inline(m[2])}</h${lvl}>`);
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) { flushAll(); out.push('<hr>'); continue; }
    if ((m = line.match(/^\s*[-*+]\s+(.+)$/))) { flushPara(); if (!list || list.type !== 'ul') { flushList(); list = { type: 'ul', items: [] }; } list.items.push(m[1]); continue; }
    if ((m = line.match(/^\s*\d+[.)]\s+(.+)$/))) { flushPara(); if (!list || list.type !== 'ol') { flushList(); list = { type: 'ol', items: [] }; } list.items.push(m[1]); continue; }
    if (list && /^\s{2,}\S/.test(raw)) { list.items[list.items.length - 1] += ' ' + line.trim(); continue; }
    flushList();
    if (/^!\[[^\]]*\]\([^)]+\)$/.test(line.trim())) { flushPara(); out.push(inline(line.trim())); continue; }
    para.push(line);
  }
  flushAll();
  return out.join('\n');
}

// Render already-escaped lines (used for blockquote contents).
function renderMarkdownEscaped(lines) {
  return lines.join('\n').split(/\n{2,}/).map((p) => `<p>${inline(p.replace(/\n/g, '<br>'))}</p>`).join('');
}

export function readingMinutes(md = '') {
  const words = String(md).replace(/[#>*_`\[\]()!-]/g, ' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
