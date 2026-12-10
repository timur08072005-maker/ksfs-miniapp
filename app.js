/* KSFS+ Telegram Mini App — боевая логика на реальном каталоге (miniapp-catalog.json + miniapp-transcripts.json) */

const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
const isInTelegram = Boolean(tg && tg.initData && tg.initData.length > 0);

// Словарь синонимов и частых вариантов написания
const SYNONYMS = [
  ['усеймин', 'усаймин', 'усаймина', 'усеймина'],
  ['таухид', 'единобожие', 'единобожия', 'шахада', 'ля иляха', 'монотеизм'],
  ['рия', 'показуха', 'показухи', 'искренность', 'ихлас'],
  ['кадар', 'предопределение', 'предопределении', 'када'],
  ['намаз', 'молитва', 'фаджр', 'молитвы'],
  ['пост', 'рамадан', 'ураза', 'поста'],
  ['акыда', 'вероубеждение', 'убеждения', 'иман', 'вера'],
  ['хадисы', 'хадис', 'сунна', 'сунны'],
  ['назратулла', 'назратуллах', 'абу марьям'],
  ['мурджииты', 'мурджиты', 'мурджиитам'],
  ['хариджиты', 'хавариджи', 'хариджитов'],
  ['ширк', 'многобожие', 'многобожия'],
  ['таджвид', 'коран', 'чтение']
];

const ICON = {
  chevron: '<svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>',
  bookmark: (on) => `<svg viewBox="0 0 24 24" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h12a1 1 0 011 1v16l-7-4-7 4V5a1 1 0 011-1z"/></svg>`,
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 4v5c0 4.5-3 8-7 9-4-1-7-4.5-7-9V7l7-4z"/></svg>',
  ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M10 14L20 4M18 13v5a2 2 0 01-2 2H6a2 2 0 01-2-2V8a2 2 0 012-2h5"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h7l5 5v13a1 1 0 01-1 1H7a1 1 0 01-1-1V4a1 1 0 011-1z"/><path d="M14 3v5h5"/></svg>'
};

const SUBJECT_SHORT = {
  akida: 'Акыда',
  manhaj: 'Манхадж',
  tafsir: 'Тафсир',
  hadith: 'Хадис',
  fiqh: 'Фикх',
  tarbiya: 'Тарбия',
  sira: 'Сира',
  ramadan: 'Рамадан',
  other: 'Другое'
};

// Глобальное состояние
let DB = null;
let TRANSCRIPTS = { files: 0, chunks: [] };
let userState = { done: {}, bookmarks: [], lastCourse: null };
let navStack = [{ type: 'tab', tab: 'home' }];
let catalogMode = 'subjects'; // subjects | lecturers | booksAZ
let catalogScope = 'all';     // all | published | cleaned
let selectedSubject = null;
let selectedBookSection = 'Все';
let bookFilterText = '';
let searchQuery = '';
let searchScope = 'all';      // all | courses | speech | books
let azFilterText = '';
let activeSheet = null;

// Безопасное экранирование HTML
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function haptic(kind = 'select') {
  try {
    if (!tg || !tg.HapticFeedback) return;
    if (kind === 'select') tg.HapticFeedback.selectionChanged();
    else tg.HapticFeedback.impactOccurred(kind);
  } catch (_) {}
}

function openTgLink(url) {
  if (!url) return;
  haptic('light');
  if (tg && typeof tg.openTelegramLink === 'function' && url.startsWith('https://t.me/')) {
    tg.openTelegramLink(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add('hidden'), 2300);
}

// Хранилище: облако Telegram (CloudStorage) с запасным localStorage
function loadUserState() {
  return new Promise((resolve) => {
    const readLocal = () => {
      try {
        const raw = localStorage.getItem('ksfs_state_v1');
        if (raw) userState = { done: {}, bookmarks: [], lastCourse: null, ...JSON.parse(raw) };
      } catch (_) {}
      resolve();
    };
    if (isInTelegram && tg.CloudStorage && typeof tg.CloudStorage.getItems === 'function') {
      try {
        tg.CloudStorage.getItems(['ksfs_done', 'ksfs_bm', 'ksfs_last'], (err, vals) => {
          if (err || !vals) return readLocal();
          try {
            if (vals.ksfs_done) userState.done = JSON.parse(vals.ksfs_done);
            if (vals.ksfs_bm) userState.bookmarks = JSON.parse(vals.ksfs_bm);
            if (vals.ksfs_last) userState.lastCourse = vals.ksfs_last;
          } catch (_) {}
          resolve();
        });
      } catch (_) {
        readLocal();
      }
    } else {
      readLocal();
    }
  });
}

function saveUserState() {
  try {
    localStorage.setItem('ksfs_state_v1', JSON.stringify(userState));
  } catch (_) {}
  if (isInTelegram && tg.CloudStorage && typeof tg.CloudStorage.setItem === 'function') {
    try {
      tg.CloudStorage.setItem('ksfs_done', JSON.stringify(userState.done));
      tg.CloudStorage.setItem('ksfs_bm', JSON.stringify(userState.bookmarks));
      if (userState.lastCourse) tg.CloudStorage.setItem('ksfs_last', userState.lastCourse);
    } catch (_) {}
  }
}

// Справочники и поиск
function getLecturer(id) {
  return DB.lecturers.find((l) => l.id === id) || { id, name: id, tazkiya: [] };
}

function getSubject(id) {
  if (!id) return { id: '_none', name: 'Общие курсы и циклы' };
  return DB.subjects.find((s) => s.id === id) || { id, name: id };
}

function getCourse(id) {
  return DB.courses.find((c) => c.id === id) || null;
}

function lessonLabel(l) {
  if (l.title && !/^Урок\s*№?\s*\d+$/i.test(l.title.trim())) return `${l.n}. ${l.title}`;
  return `Урок ${l.n}`;
}

function courseProgress(c) {
  const total = c.lessons && c.lessons.length ? c.lessons.length : (c.lessons_count || 0);
  if (!total || !c.lessons) return { done: 0, total, pct: 0 };
  const done = c.lessons.filter((l) => userState.done[`${c.id}:${l.n}`]).length;
  return { done, total, pct: Math.round((done / total) * 100) };
}

function normText(s) {
  return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[‘’'«»"()]/g, ' ');
}

function expandQuery(q) {
  const words = normText(q).trim().split(/\s+/).filter(Boolean);
  return words.map((w) => {
    const grp = SYNONYMS.find((g) => g.some((v) => v === w || (w.length >= 5 && v.length >= 5 && (v.startsWith(w) || w.startsWith(v)))));
    return grp ? [...new Set([w, ...grp])] : [w];
  });
}

function matchesExpanded(hay, expanded) {
  if (!expanded.length) return true;
  const n = normText(hay);
  return expanded.every((vars) => vars.some((v) => {
    if (v.length <= 4) {
      const re = new RegExp(`(?:^|[^а-яa-z0-9])${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
      return re.test(n);
    }
    return n.includes(v);
  }));
}

function pluralRu(n, one, few, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (b === 1 && a !== 11) return one;
  if (b >= 2 && b <= 4 && !(a >= 12 && a <= 14)) return few;
  return many;
}

function lessonsWord(n, unit) {
  return unit === 'lecture'
    ? pluralRu(n, 'лекция', 'лекции', 'лекций')
    : pluralRu(n, 'урок', 'урока', 'уроков');
}

function smartExcerpt(text, expanded, maxLen = 220) {
  if (text.length <= maxLen) return text;
  const n = normText(text);
  const terms = [...new Set(expanded.flat().filter((w) => w.length >= 3))];
  let hitIdx = -1;
  for (const v of terms) {
    let idx = -1;
    if (v.length <= 4) {
      const m = n.match(new RegExp(`(?:^|[^а-яa-z0-9])${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'));
      if (m) idx = m.index;
    } else {
      idx = n.indexOf(v);
    }
    if (idx >= 0 && (hitIdx < 0 || idx < hitIdx)) hitIdx = idx;
  }
  if (hitIdx < 0 || hitIdx < maxLen * 0.6) return text.slice(0, maxLen) + '…';
  const start = Math.max(0, hitIdx - 70);
  const end = Math.min(text.length, start + maxLen);
  return (start > 0 ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : '');
}

function highlightText(text, expanded) {
  let out = esc(text);
  const terms = [...new Set(expanded.flat().filter((w) => w.length >= 3))].sort((a, b) => b.length - a.length);
  if (!terms.length) return out;
  const longTerms = terms.filter((t) => t.length > 4).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const shortTerms = terms.filter((t) => t.length <= 4).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (longTerms.length) {
    out = out.replace(new RegExp(`(${longTerms.join('|')})`, 'gi'), '<mark>$1</mark>');
  }
  if (shortTerms.length) {
    out = out.replace(new RegExp(`(^|[^а-яёa-z0-9>])(${shortTerms.join('|')})(?=$|[^а-яёa-z0-9<])`, 'gi'), '$1<mark>$2</mark>');
  }
  return out;
}

// Навигация
function currentView() {
  return navStack[navStack.length - 1];
}

function pushView(v) {
  haptic('select');
  navStack.push(v);
  render();
  window.scrollTo({ top: 0 });
}

function goBack() {
  if (navStack.length > 1) {
    haptic('select');
    navStack.pop();
    render();
    window.scrollTo({ top: 0 });
  }
}

function switchTab(tab) {
  haptic('select');
  navStack = [{ type: 'tab', tab }];
  render();
  window.scrollTo({ top: 0 });
}

function openSearch(prefill = '') {
  searchQuery = prefill;
  if (currentView().type !== 'search') pushView({ type: 'search' });
  else render();
  setTimeout(() => {
    const inp = document.getElementById('searchInput');
    if (inp) inp.focus();
  }, 40);
}

function openCourse(id) {
  userState.lastCourse = id;
  saveUserState();
  pushView({ type: 'course', id });
}

function openLecturer(id) {
  pushView({ type: 'lecturer', id });
}

function openSubjectCatalog(subId) {
  catalogMode = 'subjects';
  selectedSubject = subId;
  catalogScope = 'all';
  navStack = [{ type: 'tab', tab: 'catalog' }];
  haptic('select');
  render();
  window.scrollTo({ top: 0 });
}

function toggleBookmark(id, ev) {
  if (ev) ev.stopPropagation();
  haptic('light');
  const idx = userState.bookmarks.indexOf(id);
  if (idx >= 0) {
    userState.bookmarks.splice(idx, 1);
    showToast('Убрано из закладок');
  } else {
    userState.bookmarks.push(id);
    showToast('Сохранено в «Моё»');
  }
  saveUserState();
  render();
}

function toggleLessonDone(courseId, lessonN, ev) {
  if (ev) ev.stopPropagation();
  haptic('light');
  const key = `${courseId}:${lessonN}`;
  if (userState.done[key]) delete userState.done[key];
  else {
    userState.done[key] = 1;
    userState.lastCourse = courseId;
  }
  saveUserState();
  render();
}

// Шторка запуска урока в родном плеере Telegram
function openLessonSheet(courseId, lessonN, highlightTs = null) {
  const c = getCourse(courseId);
  if (!c) return;
  const l = (c.lessons || []).find((x) => x.n === lessonN);
  if (!l) return;
  activeSheet = { courseId, lessonN, url: l.url || c.card_url || c.source_url };
  userState.lastCourse = courseId;
  saveUserState();

  const lec = getLecturer(c.lecturer);
  document.getElementById('sheetKicker').textContent = c.cleaned
    ? 'Очищенный звук · родной плеер Telegram'
    : 'Родной плеер Telegram';
  document.getElementById('sheetTitle').textContent = lessonLabel(l);
  document.getElementById('sheetSub').textContent = `${c.title} · ${lec.name}` + (highlightTs ? ` · момент ${highlightTs}` : '');

  const tcBox = document.getElementById('sheetTimecodes');
  if (l.tc && l.tc.length) {
    tcBox.classList.remove('hidden');
    tcBox.innerHTML = l.tc.map((t) => `<div class="tc-line">${esc(t.replace(' – ', ' '))}</div>`).join('');
  } else {
    tcBox.classList.add('hidden');
  }

  const done = Boolean(userState.done[`${courseId}:${lessonN}`]);
  document.getElementById('sheetToggleDoneBtn').textContent = done ? 'Снять отметку о прослушивании' : 'Отметить урок пройденным';
  document.getElementById('lessonSheet').classList.remove('hidden');
  haptic('select');
}

function closeLessonSheet() {
  document.getElementById('lessonSheet').classList.add('hidden');
  activeSheet = null;
}

// Переиспользуемая карточка курса
function courseCardHtml(c, opts = {}) {
  const lec = getLecturer(c.lecturer);
  const prog = courseProgress(c);
  const starred = userState.bookmarks.includes(c.id);
  const statusChip = c.cleaned
    ? '<span class="chip chip-clean">Чистый звук</span>'
    : c.published
      ? '<span class="chip chip-in">В KSFS+</span>'
      : '<span class="chip">В канале лектора</span>';
  const countText = c.lessons_count ? `${c.lessons_count} ${lessonsWord(c.lessons_count, c.unit)}` : '';

  return `
    <div class="card card-interactive" onclick="openCourse('${c.id}')">
      <div class="card-row-head">
        <div style="min-width:0;flex:1">
          <div class="card-title">${esc(c.title)}${c.edition ? ` <span class="card-edition">· ${esc(c.edition)}</span>` : ''}</div>
          ${!opts.hideLecturer ? `<div class="card-sub">${esc(lec.name)}</div>` : ''}
          ${opts.showAuthor && c.author ? `<div class="card-sub">${esc(c.author)}</div>` : ''}
        </div>
        <button class="bookmark-btn ${starred ? 'active' : ''}" type="button" onclick="toggleBookmark('${c.id}', event)" aria-label="В закладки">
          ${ICON.bookmark(starred)}
        </button>
      </div>
      <div class="card-footer">
        <div class="meta-chips">
          ${statusChip}
          ${countText ? `<span class="chip">${esc(countText)}</span>` : ''}
          ${prog.done > 0 ? `<span class="chip chip-clean">${prog.done}/${prog.total}</span>` : ''}
        </div>
        ${ICON.chevron}
      </div>
    </div>
  `;
}

// ЭКРАН 1: ГЛАВНАЯ
function renderHome() {
  const publishedCount = DB.courses.filter((c) => c.published).length;
  const cleanedCourses = DB.courses.filter((c) => c.cleaned);
  const resumeCourse = (userState.lastCourse && getCourse(userState.lastCourse))
    || getCourse('C0004')
    || cleanedCourses[0]
    || DB.courses[0];
  const prog = courseProgress(resumeCourse);
  const nextLesson = (resumeCourse.lessons || []).find((l) => !userState.done[`${resumeCourse.id}:${l.n}`])
    || (resumeCourse.lessons || [])[0];

  const subjectCards = DB.subjects.map((s) => {
    const cnt = DB.courses.filter((c) => c.subject === s.id).length;
    return { id: s.id, name: SUBJECT_SHORT[s.id] || s.name, cnt };
  }).filter((s) => s.cnt > 0);

  return `
    <section class="hero-card">
      <div class="hero-top">
        <span class="hero-kicker">Учебная библиотека KSFS+</span>
        <span class="basmala">﷽</span>
      </div>
      <h1 class="hero-heading">Лекции, книги и разборы проверенных устазов</h1>
      <div class="stats-row">
        <div class="stat-tile">
          <div class="stat-num">${DB.courses.length}</div>
          <div class="stat-label">${pluralRu(DB.courses.length, 'курс', 'курса', 'курсов')}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-num">${DB.lecturers.length}</div>
          <div class="stat-label">${pluralRu(DB.lecturers.length, 'лектор', 'лектора', 'лекторов')}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-num">${DB.books.length}</div>
          <div class="stat-label">${pluralRu(DB.books.length, 'книга', 'книги', 'книг')} PDF</div>
        </div>
      </div>
    </section>

    <button class="search-trigger" type="button" onclick="openSearch()">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
      <span>Найти курс, книгу, лектора или слово из речи…</span>
    </button>

    <section class="section">
      <div class="section-head">
        <span class="section-title">${prog.done > 0 ? 'Продолжить слушать' : 'Начать знакомство'}</span>
        <span class="chip chip-clean">${publishedCount} ${pluralRu(publishedCount, 'курс', 'курса', 'курсов')} в KSFS+</span>
      </div>
      <div class="card card-interactive" onclick="openCourse('${resumeCourse.id}')">
        <div class="card-row-head">
          <div style="min-width:0;flex:1">
            <div class="card-title">${esc(resumeCourse.title)}${resumeCourse.edition ? ` <span class="card-edition">· ${esc(resumeCourse.edition)}</span>` : ''}</div>
            <div class="card-sub">${esc(getLecturer(resumeCourse.lecturer).name)}</div>
          </div>
          ${prog.total ? `<span class="chip chip-clean">${prog.done}/${prog.total}</span>` : ''}
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${prog.pct}%"></div></div>
        ${nextLesson ? `
          <div class="card-footer">
            <div class="card-sub" style="margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
              ${prog.done > 0 ? 'Дальше: ' : ''}${esc(lessonLabel(nextLesson))}
            </div>
            <button class="btn-inline btn-inline-primary" type="button" onclick="event.stopPropagation(); openLessonSheet('${resumeCourse.id}', ${nextLesson.n})">
              ${ICON.play}<span>Слушать</span>
            </button>
          </div>
        ` : ''}
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <span class="section-title">Разделы знаний</span>
        <button class="link-btn" type="button" onclick="switchTab('catalog')">Весь каталог</button>
      </div>
      <div class="subject-grid">
        ${subjectCards.slice(0, 6).map((s) => `
          <button class="subject-tile" type="button" onclick="openSubjectCatalog('${s.id}')">
            <span class="subject-tile-name">${esc(s.name)}</span>
            <span class="subject-tile-cnt">${s.cnt} ${pluralRu(s.cnt, 'курс', 'курса', 'курсов')}</span>
          </button>
        `).join('')}
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <span class="section-title">Очищенный звук в KSFS+ (${cleanedCourses.length})</span>
      </div>
      ${cleanedCourses.map((c) => courseCardHtml(c)).join('')}
    </section>
  `;
}

// ЭКРАН 2: КАТАЛОГ (По предметам / По лекторам / Книги А–Я + фильтр готовности)
function filterByScope(list) {
  if (catalogScope === 'published') return list.filter((c) => c.published);
  if (catalogScope === 'cleaned') return list.filter((c) => c.cleaned);
  return list;
}

function renderCatalog() {
  const pubCnt = DB.courses.filter((c) => c.published).length;
  const cleanCnt = DB.courses.filter((c) => c.cleaned).length;
  const scoped = filterByScope(DB.courses);

  const scopePills = `
    <div class="pills-row">
      <button class="pill ${catalogScope === 'all' ? 'active' : ''}" type="button" onclick="catalogScope='all'; render()">Все (${DB.courses.length})</button>
      <button class="pill ${catalogScope === 'published' ? 'active' : ''}" type="button" onclick="catalogScope='published'; render()">В KSFS+ (${pubCnt})</button>
      <button class="pill ${catalogScope === 'cleaned' ? 'active' : ''}" type="button" onclick="catalogScope='cleaned'; render()">Чистый звук (${cleanCnt})</button>
    </div>
  `;

  let body = '';
  if (catalogMode === 'subjects') {
    const looseCnt = scoped.filter((c) => !c.subject).length;
    const subPills = `
      <div class="pills-row">
        <button class="pill ${!selectedSubject ? 'active' : ''}" type="button" onclick="selectedSubject=null; render()">Все разделы</button>
        ${DB.subjects.map((s) => {
          const cnt = scoped.filter((c) => c.subject === s.id).length;
          if (!cnt) return '';
          return `<button class="pill ${selectedSubject === s.id ? 'active' : ''}" type="button" onclick="selectedSubject='${s.id}'; render()">${esc(SUBJECT_SHORT[s.id] || s.name)} (${cnt})</button>`;
        }).join('')}
        ${looseCnt ? `<button class="pill ${selectedSubject === '_none' ? 'active' : ''}" type="button" onclick="selectedSubject='_none'; render()">Общие (${looseCnt})</button>` : ''}
      </div>
    `;
    const list = selectedSubject === '_none'
      ? scoped.filter((c) => !c.subject)
      : selectedSubject
        ? scoped.filter((c) => c.subject === selectedSubject)
        : scoped;
    // Сначала очищенные и опубликованные в KSFS+, потом остальные
    const sorted = [...list].sort((a, b) => (b.cleaned - a.cleaned) || (b.published - a.published) || a.title.localeCompare(b.title, 'ru'));
    body = subPills + (sorted.length
      ? `<div class="section">${sorted.map((c) => courseCardHtml(c, { showAuthor: true })).join('')}</div>`
      : '<div class="empty-state">В этом разделе пока нет курсов с выбранным фильтром.</div>');
  } else if (catalogMode === 'lecturers') {
    body = `<div class="section">${DB.lecturers.map((l) => {
      const cnt = scoped.filter((c) => c.lecturer === l.id).length;
      const allCnt = DB.courses.filter((c) => c.lecturer === l.id).length;
      if (catalogScope !== 'all' && cnt === 0) return '';
      return `
        <div class="card card-interactive" onclick="openLecturer('${l.id}')">
          <div class="card-footer">
            <div style="min-width:0;flex:1">
              <div class="card-title">${esc(l.name)}</div>
              <div class="meta-chips" style="margin-top:6px">
                <span class="chip">${catalogScope === 'all' ? `${allCnt} ${pluralRu(allCnt, 'курс', 'курса', 'курсов')}` : `${cnt} из ${allCnt}`}</span>
                ${l.tazkiya && l.tazkiya.length ? `<span class="tazkiya-badge">${ICON.shield} Тазкия</span>` : ''}
              </div>
            </div>
            ${ICON.chevron}
          </div>
        </div>
      `;
    }).join('')}</div>`;
  } else {
    // Книги А–Я: группировка по названию курса
    const expanded = expandQuery(azFilterText);
    const groups = {};
    scoped.forEach((c) => {
      if (expanded.length && !matchesExpanded(`${c.title} ${c.author || ''} ${getLecturer(c.lecturer).name}`, expanded)) return;
      if (!groups[c.title]) groups[c.title] = [];
      groups[c.title].push(c);
    });
    const titles = Object.keys(groups).sort((a, b) => a.replace(/^[«"\s]+/, '').localeCompare(b.replace(/^[«"\s]+/, ''), 'ru'));
    body = `
      <div class="search-input-wrap" style="border-color:var(--border)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input id="azFilterInput" class="search-input" type="text" value="${esc(azFilterText)}" oninput="azFilterText=this.value; renderAzListOnly()" placeholder="Отфильтровать книги по названию…" />
        ${azFilterText ? '<button class="clear-btn" type="button" onclick="azFilterText=\'\'; render()">Сброс</button>' : ''}
      </div>
      <div id="azListBox" class="section">${renderAzGroupsHtml(titles, groups)}</div>
    `;
  }

  return `
    <div class="segmented">
      <button class="seg-btn ${catalogMode === 'subjects' ? 'active' : ''}" type="button" onclick="catalogMode='subjects'; render()">Предметы</button>
      <button class="seg-btn ${catalogMode === 'lecturers' ? 'active' : ''}" type="button" onclick="catalogMode='lecturers'; render()">Лекторы</button>
      <button class="seg-btn ${catalogMode === 'booksAZ' ? 'active' : ''}" type="button" onclick="catalogMode='booksAZ'; render()">Книги А–Я</button>
    </div>
    ${scopePills}
    ${body}
  `;
}

function renderAzGroupsHtml(titles, groups) {
  if (!titles.length) return '<div class="empty-state">Подходящих курсов не найдено.</div>';
  return titles.map((t) => {
    const items = groups[t];
    return `
      <div class="book-group">
        <div class="book-group-head">
          <div class="card-title">${esc(t)}</div>
          ${items[0].author ? `<div class="card-sub">${esc(items[0].author)}</div>` : ''}
        </div>
        ${items.map((c) => `
          <button class="book-group-item" type="button" onclick="openCourse('${c.id}')">
            <div style="min-width:0;flex:1">
              <div style="font-size:13px;font-weight:600">${esc(getLecturer(c.lecturer).name)}${c.edition ? ` · ${esc(c.edition)}` : ''}</div>
              <div class="card-sub" style="margin-top:2px">
                ${c.cleaned ? 'Чистый звук в KSFS+' : c.published ? 'В KSFS+' : 'В канале лектора'}${c.lessons_count ? ` · ${c.lessons_count} ${lessonsWord(c.lessons_count, c.unit)}` : ''}
              </div>
            </div>
            ${ICON.chevron}
          </button>
        `).join('')}
      </div>
    `;
  }).join('');
}

function renderAzListOnly() {
  const scoped = filterByScope(DB.courses);
  const expanded = expandQuery(azFilterText);
  const groups = {};
  scoped.forEach((c) => {
    if (expanded.length && !matchesExpanded(`${c.title} ${c.author || ''} ${getLecturer(c.lecturer).name}`, expanded)) return;
    if (!groups[c.title]) groups[c.title] = [];
    groups[c.title].push(c);
  });
  const titles = Object.keys(groups).sort((a, b) => a.replace(/^[«"\s]+/, '').localeCompare(b.replace(/^[«"\s]+/, ''), 'ru'));
  const box = document.getElementById('azListBox');
  if (box) box.innerHTML = renderAzGroupsHtml(titles, groups);
}

// ЭКРАН 3: ЕДИНАЯ БИБЛИОТЕКА КНИГ PDF
function renderBooks() {
  const sections = ['Все', ...new Set(DB.books.map((b) => b.section))];
  return `
    <div class="search-input-wrap" style="border-color:var(--border)">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
      <input id="bookFilterInput" class="search-input" type="text" value="${esc(bookFilterText)}" oninput="bookFilterText=this.value; renderBooksListOnly()" placeholder="Найти книгу или автора…" />
      ${bookFilterText ? '<button class="clear-btn" type="button" onclick="bookFilterText=\'\'; render()">Сброс</button>' : ''}
    </div>
    <div class="pills-row">
      ${sections.map((sec) => {
        const cnt = sec === 'Все' ? DB.books.length : DB.books.filter((b) => b.section === sec).length;
        return `<button class="pill ${selectedBookSection === sec ? 'active' : ''}" type="button" data-sec="${esc(sec)}" onclick="selectBookSection(this.dataset.sec)">${esc(sec)} (${cnt})</button>`;
      }).join('')}
    </div>
    <div id="booksListBox" class="section">${renderBooksListHtml()}</div>
  `;
}

function renderBooksListHtml() {
  const expanded = expandQuery(bookFilterText);
  const filtered = DB.books.filter((b) => {
    if (selectedBookSection !== 'Все' && b.section !== selectedBookSection) return false;
    return matchesExpanded(`${b.title} ${b.by} ${b.section}`, expanded);
  });
  if (!filtered.length) return '<div class="empty-state">Книги по такому запросу не найдены.</div>';
  return filtered.map((b) => {
    const starred = userState.bookmarks.includes(b.id);
    return `
      <div class="card">
        <div class="card-row-head">
          <div style="display:flex;gap:10px;min-width:0;flex:1">
            <div class="play-circle" style="border-radius:10px;margin-top:1px">${ICON.doc}</div>
            <div style="min-width:0;flex:1">
              <div class="card-title">${esc(b.title)}</div>
              <div class="card-sub">${esc(b.by ? `${b.by} · ${b.section}` : b.section)}</div>
            </div>
          </div>
          <button class="bookmark-btn ${starred ? 'active' : ''}" type="button" onclick="toggleBookmark('${b.id}', event)" aria-label="В закладки">
            ${ICON.bookmark(starred)}
          </button>
        </div>
        <div class="meta-chips">
          <button class="btn-inline btn-inline-primary" type="button" onclick="openTgLink('${esc(b.url)}')">
            <span>Открыть PDF в Telegram</span>${ICON.ext}
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function selectBookSection(sec) {
  haptic('select');
  selectedBookSection = sec;
  render();
}

function renderBooksListOnly() {
  const box = document.getElementById('booksListBox');
  if (box) box.innerHTML = renderBooksListHtml();
}

// ЭКРАН 4: МОЁ (ПРОГРЕСС, ЗАКЛАДКИ, НАСТРОЙКИ)
function renderMy() {
  const activeCourses = DB.courses.filter((c) => courseProgress(c).done > 0);
  const favCourses = DB.courses.filter((c) => userState.bookmarks.includes(c.id));
  const favBooks = DB.books.filter((b) => userState.bookmarks.includes(b.id));
  const canAddHome = Boolean(isInTelegram && tg && typeof tg.addToHomeScreen === 'function');
  const isDark = document.documentElement.classList.contains('dark');

  return `
    <section class="section">
      <div class="section-head"><span class="section-title">Мой прогресс (${activeCourses.length})</span></div>
      ${activeCourses.length ? activeCourses.map((c) => {
        const p = courseProgress(c);
        return `
          <div class="card card-interactive" onclick="openCourse('${c.id}')">
            <div class="card-footer">
              <div class="card-title" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(c.title)}</div>
              <span class="chip chip-clean">${p.done}/${p.total}</span>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${p.pct}%"></div></div>
          </div>
        `;
      }).join('') : '<div class="card"><div class="card-sub" style="margin:0">Отмечайте пройденные уроки галочкой внутри курса — здесь появится прогресс.</div></div>'}
    </section>

    <section class="section">
      <div class="section-head"><span class="section-title">Закладки (${favCourses.length + favBooks.length})</span></div>
      ${favCourses.map((c) => courseCardHtml(c)).join('')}
      ${favBooks.map((b) => `
        <div class="card">
          <div class="card-footer">
            <div style="min-width:0;flex:1">
              <div class="card-title">${esc(b.title)}</div>
              <div class="card-sub">Книга PDF · ${esc(b.section)}</div>
            </div>
            <button class="btn-inline btn-inline-primary" type="button" onclick="openTgLink('${esc(b.url)}')">PDF</button>
          </div>
        </div>
      `).join('')}
      ${(!favCourses.length && !favBooks.length) ? '<div class="card"><div class="card-sub" style="margin:0">Сохраняйте нужные курсы и книги значком закладки.</div></div>' : ''}
    </section>

    <section class="section">
      <div class="section-head"><span class="section-title">Библиотека и удобство</span></div>
      <div class="card">
        ${canAddHome ? '<button class="btn-primary" type="button" onclick="addShortcut()">Добавить иконку KSFS+ на экран телефона</button>' : ''}
        <button class="btn-secondary" type="button" onclick="openTgLink('https://t.me/kkssffss/188')">Открыть группу KSFS+ в Telegram</button>
        ${!isInTelegram ? `<button class="btn-secondary" type="button" onclick="togglePreviewTheme()">Переключить тему: ${isDark ? 'сейчас тёмная' : 'сейчас светлая'}</button>` : ''}
        <div class="card-sub" style="margin:0">
          ${isInTelegram ? 'Прогресс и закладки хранятся в вашем облаке Telegram — без логинов и паролей.' : 'В Telegram тема подстраивается сама, а закладки и прогресс сохраняются в облаке Telegram.'}
        </div>
      </div>
    </section>
  `;
}

function addShortcut() {
  try {
    if (tg && typeof tg.addToHomeScreen === 'function') tg.addToHomeScreen();
  } catch (_) {}
}

function togglePreviewTheme() {
  document.documentElement.classList.toggle('dark');
  render();
}

// ЭКРАН 5: УМНЫЙ ПОИСК (Курсы + Таймкоды + Расшифровки речи + Книги)
function renderSearch() {
  const hints = [
    ['усеймин', 'Усеймин'],
    ['таухид', 'таухид'],
    ['показуха', 'показуха'],
    ['кадариты', 'кадариты (из речи)'],
    ['три основы', 'три основы']
  ];

  return `
    <div class="search-input-wrap">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
      <input id="searchInput" class="search-input" type="text" value="${esc(searchQuery)}" oninput="searchQuery=this.value; renderSearchResultsOnly()" placeholder="Курс, лектор, книга или слова из урока…" />
      ${searchQuery ? '<button class="clear-btn" type="button" onclick="searchQuery=\'\'; render()">Очистить</button>' : ''}
    </div>

    <div class="pills-row">
      ${hints.map(([val, lbl]) => `<button class="pill" type="button" onclick="searchQuery='${val}'; render()">${esc(lbl)}</button>`).join('')}
    </div>

    <div class="pills-row">
      <button class="pill ${searchScope === 'all' ? 'active' : ''}" type="button" onclick="searchScope='all'; renderSearchResultsOnly(); render()">Всё</button>
      <button class="pill ${searchScope === 'courses' ? 'active' : ''}" type="button" onclick="searchScope='courses'; renderSearchResultsOnly(); render()">Курсы</button>
      <button class="pill ${searchScope === 'speech' ? 'active' : ''}" type="button" onclick="searchScope='speech'; renderSearchResultsOnly(); render()">Речь и таймкоды</button>
      <button class="pill ${searchScope === 'books' ? 'active' : ''}" type="button" onclick="searchScope='books'; renderSearchResultsOnly(); render()">Книги</button>
    </div>

    <div id="searchResultsBox" class="section">${renderSearchResultsHtml()}</div>
  `;
}

function renderSearchResultsHtml() {
  const expanded = expandQuery(searchQuery);
  if (!expanded.length) {
    return `
      <div class="card">
        <div class="card-title">Умный поиск по всей библиотеке</div>
        <div class="card-sub" style="margin:0;line-height:1.45">
          Понимает синонимы и разные написания («Усеймин» и «Усаймин», «таухид» и «Единобожие», «рия» и «показуха»). Находит курсы, книги, таймкоды и уже проиндексированные расшифровки речи (${TRANSCRIPTS.files} ур., ${TRANSCRIPTS.chunks.length} фрагм.).
        </div>
      </div>
    `;
  }

  const foundCourses = (searchScope === 'all' || searchScope === 'courses')
    ? DB.courses.filter((c) => matchesExpanded(`${c.title} ${c.author || ''} ${getLecturer(c.lecturer).name} ${getSubject(c.subject).name}`, expanded))
    : [];

  const foundTc = [];
  const foundSpeech = [];
  if (searchScope === 'all' || searchScope === 'speech') {
    DB.courses.forEach((c) => {
      (c.lessons || []).forEach((l) => {
        const hay = `${l.title || ''} ${(l.tc || []).join(' ')}`;
        if (matchesExpanded(hay, expanded)) {
          const matchedTc = (l.tc || []).filter((t) => matchesExpanded(t, expanded));
          foundTc.push({ c, l, matchedTc });
        }
      });
    });
    (TRANSCRIPTS.chunks || []).forEach((ch) => {
      if (matchesExpanded(ch.t, expanded)) {
        const c = getCourse(ch.c);
        if (c) foundSpeech.push({ c, ch });
      }
    });
  }

  const foundBooks = (searchScope === 'all' || searchScope === 'books')
    ? DB.books.filter((b) => matchesExpanded(`${b.title} ${b.by} ${b.section}`, expanded))
    : [];

  const total = foundCourses.length + foundTc.length + foundSpeech.length + foundBooks.length;
  if (!total) {
    return `<div class="empty-state">По запросу «${esc(searchQuery)}» ничего не нашлось. Попробуйте другое слово.</div>`;
  }

  let html = '';
  if (foundSpeech.length) {
    html += `
      <div class="section-head"><span class="section-title">В расшифровках речи (${foundSpeech.length})</span></div>
      ${foundSpeech.slice(0, 8).map(({ c, ch }) => `
        <div class="card card-interactive" onclick="openLessonSheet('${c.id}', ${ch.n}, '${esc(ch.ts)}')">
          <div class="card-footer">
            <div class="card-title" style="font-size:14px">${esc(c.title)} · Урок ${ch.n}</div>
            <span class="chip chip-clean">${esc(ch.ts)}</span>
          </div>
          <div class="excerpt-box">${highlightText(smartExcerpt(ch.t, expanded), expanded)}</div>
          <div class="card-sub" style="margin:0">${esc(getLecturer(c.lecturer).name)}</div>
        </div>
      `).join('')}
    `;
  }

  if (foundTc.length) {
    html += `
      <div class="section-head"><span class="section-title">Уроки и таймкоды (${foundTc.length})</span></div>
      ${foundTc.slice(0, 12).map(({ c, l, matchedTc }) => `
        <div class="card card-interactive" onclick="openLessonSheet('${c.id}', ${l.n})">
          <div class="card-title" style="font-size:14px">${esc(lessonLabel(l))}</div>
          <div class="card-sub" style="margin:0">${esc(c.title)} · ${esc(getLecturer(c.lecturer).name)}</div>
          ${matchedTc.length ? `<div class="excerpt-box">${matchedTc.slice(0, 3).map((t) => highlightText(t.replace(' – ', ' '), expanded)).join('<br>')}</div>` : ''}
        </div>
      `).join('')}
    `;
  }

  if (foundCourses.length) {
    html += `
      <div class="section-head"><span class="section-title">Курсы (${foundCourses.length})</span></div>
      ${foundCourses.slice(0, 25).map((c) => courseCardHtml(c, { showAuthor: true })).join('')}
    `;
  }

  if (foundBooks.length) {
    html += `
      <div class="section-head"><span class="section-title">Книги PDF (${foundBooks.length})</span></div>
      ${foundBooks.slice(0, 15).map((b) => `
        <div class="card card-interactive" onclick="openTgLink('${esc(b.url)}')">
          <div class="card-footer">
            <div style="min-width:0;flex:1">
              <div class="card-title" style="font-size:14px">${highlightText(b.title, expanded)}</div>
              <div class="card-sub">${esc(b.by ? `${b.by} · ${b.section}` : b.section)}</div>
            </div>
            ${ICON.ext}
          </div>
        </div>
      `).join('')}
    `;
  }

  return html;
}

function renderSearchResultsOnly() {
  const box = document.getElementById('searchResultsBox');
  if (box) box.innerHTML = renderSearchResultsHtml();
}

// ЭКРАН 6: КАРТОЧКА КУРСА
function renderCourseDetail(id) {
  const c = getCourse(id);
  if (!c) return '<div class="empty-state">Курс не найден.</div>';
  const lec = getLecturer(c.lecturer);
  const prog = courseProgress(c);
  const starred = userState.bookmarks.includes(c.id);
  const hasTranscript = TRANSCRIPTS.chunks.some((ch) => ch.c === c.id);

  return `
    <div class="card">
      <div class="card-row-head">
        <div style="min-width:0;flex:1">
          <div class="card-title" style="font-size:17px">${esc(c.title)}</div>
          ${c.author ? `<div class="card-sub">${esc(c.author)}</div>` : ''}
        </div>
        <button class="bookmark-btn ${starred ? 'active' : ''}" type="button" onclick="toggleBookmark('${c.id}', event)" aria-label="В закладки">
          ${ICON.bookmark(starred)}
        </button>
      </div>

      <button class="lecturer-bar" type="button" onclick="openLecturer('${lec.id}')">
        <div style="min-width:0">
          <div style="font-size:12px;color:var(--muted)">Лектор</div>
          <div style="font-size:14px;font-weight:600">${esc(lec.name)}</div>
        </div>
        ${lec.tazkiya && lec.tazkiya.length ? `<span class="tazkiya-badge">${ICON.shield} Тазкия</span>` : ICON.chevron}
      </button>

      <div class="meta-chips">
        ${c.cleaned ? '<span class="chip chip-clean">Чистый звук</span>' : c.published ? '<span class="chip chip-in">В KSFS+</span>' : '<span class="chip">В канале лектора</span>'}
        <span class="chip">${esc(SUBJECT_SHORT[c.subject] || getSubject(c.subject).name)}</span>
        ${c.edition ? `<span class="chip">${esc(c.edition)}</span>` : ''}
        ${c.year ? `<span class="chip">${esc(c.year)}</span>` : ''}
        ${c.lessons_count ? `<span class="chip">${c.lessons_count} ${lessonsWord(c.lessons_count, c.unit)}</span>` : ''}
        ${hasTranscript ? '<span class="chip chip-clean">Есть поиск по речи</span>' : ''}
      </div>

      ${c.published && prog.total ? `
        <div style="display:flex;flex-direction:column;gap:6px">
          <div class="card-footer">
            <span class="card-sub" style="margin:0">Прогресс по курсу</span>
            <span style="font-size:12px;font-weight:650;color:var(--accent)">${prog.done} из ${prog.total}</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${prog.pct}%"></div></div>
        </div>
      ` : ''}

      <div class="meta-chips">
        ${c.notes_url ? `<button class="btn-inline" type="button" onclick="openTgLink('${esc(c.notes_url)}')">Конспекты ${ICON.ext}</button>` : ''}
        ${c.text_url ? `<button class="btn-inline" type="button" onclick="openTgLink('${esc(c.text_url)}')">Текст книги ${ICON.ext}</button>` : ''}
        ${c.archive_url ? `<button class="btn-inline" type="button" onclick="openTgLink('${esc(c.archive_url)}')">Архив курса ${ICON.ext}</button>` : ''}
        ${c.card_url ? `<button class="btn-inline" type="button" onclick="openTgLink('${esc(c.card_url)}')">Карточка в KSFS+ ${ICON.ext}</button>` : ''}
      </div>
    </div>

    ${c.published && c.lessons && c.lessons.length ? `
      <section class="section">
        <div class="section-head">
          <span class="section-title">Уроки (${c.lessons.length})</span>
          <span class="card-sub" style="margin:0">Нажмите для прослушивания</span>
        </div>
        ${c.lessons.map((l) => {
          const done = Boolean(userState.done[`${c.id}:${l.n}`]);
          return `
            <div class="lesson-row" onclick="openLessonSheet('${c.id}', ${l.n})">
              <div class="lesson-row-top">
                <button class="check-btn ${done ? 'done' : ''}" type="button" onclick="toggleLessonDone('${c.id}', ${l.n}, event)" aria-label="Отметить пройденным">
                  ${ICON.check}
                </button>
                <div class="lesson-info">
                  <div class="lesson-title ${done ? 'done' : ''}">${esc(lessonLabel(l))}</div>
                </div>
                <div class="play-circle" aria-hidden="true">${ICON.play}</div>
              </div>
              ${l.tc && l.tc.length ? `
                <div class="tc-list">
                  ${l.tc.slice(0, 4).map((t) => `<div class="tc-line">${esc(t.replace(' – ', ' '))}</div>`).join('')}
                  ${l.tc.length > 4 ? `<div class="tc-line">и ещё ${l.tc.length - 4} ${pluralRu(l.tc.length - 4, 'таймкод', 'таймкода', 'таймкодов')}…</div>` : ''}
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </section>
    ` : `
      <div class="card">
        <div class="card-title">Курс пока в канале лектора</div>
        <div class="card-sub" style="margin:0;line-height:1.45">
          Этот курс стоит в очереди на очистку звука, расшифровку и перенос в KSFS+. Пока его можно открыть напрямую в исходном канале.
        </div>
        ${c.source_url ? `<button class="btn-primary" type="button" onclick="openTgLink('${esc(c.source_url)}')"><span>Открыть в канале лектора</span>${ICON.ext}</button>` : ''}
      </div>
    `}
  `;
}

// ЭКРАН 7: СТРАНИЦА ЛЕКТОРА И ТАЗКИИ
function renderLecturerDetail(id) {
  const lec = getLecturer(id);
  const mine = DB.courses.filter((c) => c.lecturer === id)
    .sort((a, b) => (b.cleaned - a.cleaned) || (b.published - a.published) || a.title.localeCompare(b.title, 'ru'));

  return `
    <div class="card">
      <div>
        <div class="card-title" style="font-size:17px">${esc(lec.name)}</div>
        <div class="card-sub">В каталоге KSFS+: ${mine.length} ${pluralRu(mine.length, 'курс', 'курса', 'курсов')}</div>
      </div>

      ${lec.tazkiya && lec.tazkiya.length ? `
        <div class="excerpt-box" style="display:flex;flex-direction:column;gap:8px">
          <div class="tazkiya-badge">${ICON.shield} Тазкия (рекомендации)</div>
          ${lec.tazkiya.map((t) => `
            <div style="display:flex;flex-direction:column;gap:4px">
              <div style="font-size:13px">${esc(t.what)}</div>
              <button class="link-btn" style="text-align:left" type="button" onclick="openTgLink('${esc(t.link)}')">Открыть в KSFS+ →</button>
            </div>
          `).join('')}
        </div>
      ` : `
        <div class="excerpt-box" style="color:var(--muted)">
          Тазкия ${esc(lec.tazkiya_status || 'в источниках папки пока не найдена')}.
        </div>
      `}

      ${lec.channel ? `
        <div class="meta-chips">
          <button class="btn-inline" type="button" onclick="openTgLink('${esc(lec.channel)}')">Канал лектора ${ICON.ext}</button>
        </div>
      ` : ''}
    </div>

    <section class="section">
      <div class="section-head"><span class="section-title">Курсы (${mine.length})</span></div>
      ${mine.map((c) => courseCardHtml(c, { hideLecturer: true, showAuthor: true })).join('')}
    </section>
  `;
}

// Главный рендер
function render() {
  if (!DB) return;
  const view = currentView();
  const screen = document.getElementById('screen');
  const backBtn = document.getElementById('backBtn');
  const brandMark = document.getElementById('brandMark');
  const titleEl = document.getElementById('headerTitle');
  const subEl = document.getElementById('headerSub');

  const isRoot = navStack.length === 1;
  backBtn.classList.toggle('hidden', isRoot);
  brandMark.classList.toggle('hidden', !isRoot);

  // Синхронизируем нативную кнопку «Назад» Telegram
  if (tg && tg.BackButton) {
    if (isRoot) tg.BackButton.hide();
    else tg.BackButton.show();
  }

  if (view.type === 'tab') {
    const headers = {
      home: ['KSFS+', 'Библиотека знаний'],
      catalog: ['Каталог', `${DB.courses.length} ${pluralRu(DB.courses.length, 'курс', 'курса', 'курсов')} · ${DB.lecturers.length} ${pluralRu(DB.lecturers.length, 'лектор', 'лектора', 'лекторов')}`],
      books: ['Книги PDF', `${DB.books.length} ${pluralRu(DB.books.length, 'книга', 'книги', 'книг')} по разделам`],
      my: ['Моё обучение', 'Прогресс и закладки']
    };
    titleEl.textContent = headers[view.tab][0];
    subEl.textContent = headers[view.tab][1];
    if (view.tab === 'home') screen.innerHTML = renderHome();
    if (view.tab === 'catalog') screen.innerHTML = renderCatalog();
    if (view.tab === 'books') screen.innerHTML = renderBooks();
    if (view.tab === 'my') screen.innerHTML = renderMy();
  } else if (view.type === 'search') {
    titleEl.textContent = 'Умный поиск';
    subEl.textContent = 'курсы, книги, таймкоды и речь';
    screen.innerHTML = renderSearch();
  } else if (view.type === 'course') {
    const c = getCourse(view.id);
    titleEl.textContent = c ? c.title : 'Курс';
    subEl.textContent = c ? getLecturer(c.lecturer).name : '';
    screen.innerHTML = renderCourseDetail(view.id);
  } else if (view.type === 'lecturer') {
    const l = getLecturer(view.id);
    titleEl.textContent = l.name;
    subEl.textContent = 'Страница лектора';
    screen.innerHTML = renderLecturerDetail(view.id);
  }

  const activeTab = view.type === 'tab' ? view.tab : null;
  document.querySelectorAll('.tab-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === activeTab);
  });
  document.getElementById('myDot').classList.toggle('hidden', userState.bookmarks.length === 0);
}

// Инициализация
function applyTelegramTheme() {
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      if (tg.colorScheme === 'dark') document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');
      tg.onEvent('themeChanged', () => {
        document.documentElement.classList.toggle('dark', tg.colorScheme === 'dark');
      });
      if (tg.BackButton) tg.BackButton.onClick(goBack);
    } catch (_) {}
  } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    document.documentElement.classList.add('dark');
  }
}

async function boot() {
  applyTelegramTheme();
  document.getElementById('backBtn').addEventListener('click', goBack);
  document.getElementById('searchTopBtn').addEventListener('click', () => openSearch());
  document.querySelectorAll('.tab-item').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.getElementById('sheetCloseBtn').addEventListener('click', closeLessonSheet);
  document.getElementById('lessonSheet').addEventListener('click', (e) => {
    if (e.target.id === 'lessonSheet') closeLessonSheet();
  });
  document.getElementById('sheetOpenGroupBtn').addEventListener('click', () => {
    if (activeSheet && activeSheet.url) openTgLink(activeSheet.url);
    closeLessonSheet();
  });
  document.getElementById('sheetToggleDoneBtn').addEventListener('click', () => {
    if (!activeSheet) return;
    toggleLessonDone(activeSheet.courseId, activeSheet.lessonN);
    closeLessonSheet();
  });

  try {
    const [catResp, trResp] = await Promise.all([
      fetch('data/miniapp-catalog.json'),
      fetch('data/miniapp-transcripts.json').catch(() => null)
    ]);
    DB = await catResp.json();
    if (trResp && trResp.ok) TRANSCRIPTS = await trResp.json();
    await loadUserState();

    // Поддержка глубокой ссылки при открытии из бота (start_param = C0004)
    const startParam = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param)
      || new URLSearchParams(location.search).get('course');
    if (startParam && getCourse(startParam)) {
      navStack = [{ type: 'tab', tab: 'home' }, { type: 'course', id: startParam }];
    }
    render();
  } catch (err) {
    document.getElementById('screen').innerHTML =
      `<div class="empty-state">Не удалось загрузить каталог KSFS+. Проверьте соединение и обновите страницу.</div>`;
  }
}

boot();
