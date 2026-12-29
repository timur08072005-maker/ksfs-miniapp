/* Безопасный рендер Markdown конспектов с изоляцией арабского RTL (<bdi>) и кликабельными сносками */

const ARABIC_RUN_RE = /([\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF](?:[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0640\s]*[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF])?)/g;

function wrapArabicInline(escapedText) {
  return escapedText.replace(ARABIC_RUN_RE, (m) => {
    const cls = m.length <= 28 ? 'ar-inline ar-nowrap' : 'ar-inline';
    return `<bdi lang="ar" dir="rtl" class="${cls}">${m}</bdi>`;
  });
}

function formatRichText(raw) {
  return wrapArabicInline(esc(raw)).replace(/«(<bdi[^>]*>.*?<\/bdi>)»/g, '\u2066«$1»\u2069');
}

function renderInlineMd(raw, fnNumById = {}) {
  if (!raw) return '';
  const tokens = [];
  const stash = (html) => {
    const key = `\u0000T${tokens.length}\u0000`;
    tokens.push(html);
    return key;
  };

  // Сначала выносим сноски [^id] и ссылки [текст](url), экранируя все значения
  let s = String(raw);
  s = s.replace(/\[\^([^\]]+)\]/g, (_, id) => {
    const fid = id.trim();
    const num = fnNumById[fid];
    if (!num) return '';
    return stash(`<button class="fn-ref" type="button" data-action="open-fn" data-fn-id="${esc(fid)}" aria-label="Примечание ${num}">${num}</button>`);
  });

  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const safe = safeUrl(href);
    const inner = renderInlineSimple(label);
    if (!safe) return stash(inner);
    if (safe.startsWith('#')) {
      return stash(`<a href="${esc(safe)}" data-action="jump-anchor" data-anchor="${esc(safe.slice(1))}">${inner}</a>`);
    }
    return stash(`<a href="${esc(safe)}" data-action="open-ext" data-url="${esc(safe)}" target="_blank" rel="noopener noreferrer">${inner}</a>`);
  });

  // Жирный и курсив (безопасно после экранирования)
  s = renderInlineSimple(s);

  return s.replace(/\u0000T(\d+)\u0000/g, (_, idx) => tokens[Number(idx)] || '');
}

function renderInlineSimple(raw) {
  let s = esc(raw);
  // Жирный + курсив (***...***)
  s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  // Жирный (**...**)
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Курсив (*...*)
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  // Оборачиваем арабские вставки внутри уже экранированного HTML (вне тегов)
  const out = s.split(/(<[^>]+>)/g).map((part) => {
    if (!part || part.startsWith('<')) return part;
    return wrapArabicInline(part);
  }).join('');
  return out.replace(/«(<bdi[^>]*>.*?<\/bdi>)»/g, '\u2066«$1»\u2069');
}

function renderNoteBlocksHtml(note) {
  const fnNumById = {};
  (note.footnotes || []).forEach((fn) => { fnNumById[fn.id] = fn.n; });

  const parts = (note.blocks || []).map((b) => {
    switch (b.type) {
      case 'h2':
        return `<h2 class="reader-h2" id="sec-${esc(b.id)}">${renderInlineMd(b.text, fnNumById)}</h2>`;
      case 'h3':
        return `<h3 class="reader-h3" id="sec-${esc(b.id)}">${renderInlineMd(b.text, fnNumById)}</h3>`;
      case 'p':
        return `<p class="reader-p">${renderInlineMd(b.text, fnNumById)}</p>`;
      case 'source':
        return `<div class="reader-source">${renderInlineMd(b.text, fnNumById)}</div>`;
      case 'isnad':
        return `<div class="reader-isnad">${renderInlineMd(b.text, fnNumById)}</div>`;
      case 'definition':
        return `<div class="reader-definition">${(b.lines || []).map((ln) => `<p style="margin:0">${renderInlineMd(ln, fnNumById)}</p>`).join('')}</div>`;
      case 'quote':
        return `<div class="reader-definition">${(b.lines || []).map((ln) => `<p style="margin:0">${renderInlineMd(ln, fnNumById)}</p>`).join('')}</div>`;
      case 'quote_ar':
        return `
          <figure class="ar-quote">
            <div class="ar-quote-text" lang="ar" dir="rtl">${(b.ar || []).map((ln) => `<div class="ar-quote-line">${esc(ln)}</div>`).join('')}</div>
            ${b.tr && b.tr.length ? `<figcaption class="ar-quote-tr">${b.tr.map((ln) => `<p>${renderInlineMd(ln, fnNumById)}</p>`).join('')}</figcaption>` : ''}
          </figure>
        `;
      case 'ul':
        return `<ul class="reader-list">${(b.items || []).map((it) => `<li>${renderInlineMd(it, fnNumById)}</li>`).join('')}</ul>`;
      case 'ol':
        return `<ol class="reader-list">${(b.items || []).map((it) => `<li>${renderInlineMd(it, fnNumById)}</li>`).join('')}</ol>`;
      default:
        return '';
    }
  });

  if (note.footnotes && note.footnotes.length) {
    parts.push(`
      <section class="footnotes-summary" aria-label="Примечания">
        <h2>Примечания (${note.footnotes.length})</h2>
        ${note.footnotes.map((fn) => `
          <div class="fn-row" id="fn-${esc(fn.id)}">
            <span class="fn-num">[${fn.n}]</span>
            <div>${renderInlineMd(fn.text, {})}</div>
          </div>
        `).join('')}
      </section>
    `);
  }

  return parts.join('');
}
