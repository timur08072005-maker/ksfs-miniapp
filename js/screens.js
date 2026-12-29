/* Генераторы HTML-экранов KSFS+ Mini App (без inline onclick — всё через data-action) */

function courseCardHtml(c, opts = {}) {
  const lec = getLecturer(c.lecturer);
  const prog = courseProgress(c);
  const starred = userState.bookmarks.includes(c.id);
  const noteCnt = countCourseNotes(c.id);
  const hasImportedNote = NOTES_INDEX.some((n) => (n.related_courses || []).includes(c.id));

  const statusChip = c.cleaned
    ? '<span class="chip chip-clean">Чистый звук</span>'
    : c.published
      ? '<span class="chip chip-in">В KSFS+</span>'
      : '<span class="chip">В канале лектора</span>';
  const countText = c.lessons_count ? `${c.lessons_count}\u00a0${lessonsWord(c.lessons_count, c.unit)}` : '';

  const edText = c.edition ? formatEdition(c.edition) : '';
  const isShortEd = edText && edText.length <= 12;

  return `
    <article class="card">
      <div class="card-row-head">
        <button class="card-body-min" style="border:none;background:transparent;padding:0;text-align:left;cursor:pointer" type="button" data-action="open-course" data-course-id="${esc(c.id)}">
          <div class="card-title">${esc(c.title)}${isShortEd ? `<span class="card-edition">\u00a0·\u00a0${esc(edText)}</span>` : ''}</div>
          ${edText && !isShortEd ? `<div class="card-sub" style="color:var(--text);font-weight:500">${esc(edText)}</div>` : ''}
          ${!opts.hideLecturer ? `<div class="card-sub">${esc(lec.name)}</div>` : ''}
          ${opts.showAuthor && c.author ? `<div class="card-sub">${esc(c.author)}</div>` : ''}
        </button>
        <button class="bookmark-btn ${starred ? 'active' : ''}" type="button" data-action="toggle-bookmark" data-bm-id="${esc(c.id)}" aria-label="${starred ? 'Убрать из закладок' : 'Добавить в закладки'}" aria-pressed="${starred}">
          ${ICON.bookmark(starred)}
        </button>
      </div>
      <div class="card-footer">
        <div class="meta-chips">
          ${statusChip}
          ${countText ? `<span class="chip">${esc(countText)}</span>` : ''}
          ${hasImportedNote ? '<span class="chip chip-note">Есть конспект</span>' : ''}
          ${noteCnt ? `<span class="chip chip-note">${noteCnt}\u00a0${pluralRu(noteCnt, 'заметка', 'заметки', 'заметок')}</span>` : ''}
          ${prog.done > 0 ? `<span class="chip chip-clean">${prog.done}/${prog.total}</span>` : ''}
        </div>
        ${ICON.chevron}
      </div>
    </article>
  `;
}

function noteCardHtml(n) {
  const starred = userState.bookmarks.includes(`note:${n.id}`);
  const rp = userState.readPos[n.id];
  const pct = rp ? Math.round((rp.pct || 0) * 100) : 0;

  return `
    <article class="card">
      <div class="card-row-head">
        <button class="card-body-min" style="border:none;background:transparent;padding:0;text-align:left;cursor:pointer" type="button" data-action="open-note" data-note-id="${esc(n.id)}">
          <div class="meta-chips" style="margin-bottom:6px">
            <span class="chip chip-note">${esc(n.kind_label)}</span>
            <span class="chip">~${n.read_minutes}\u00a0мин</span>
            ${pct >= 5 ? `<span class="chip chip-clean">${pct >= 96 ? 'Прочитано' : `Прочитано ${pct}%`}</span>` : ''}
          </div>
          <div class="card-title">${formatRichText(n.title)}</div>
          ${n.subtitle ? `<div class="card-sub">${formatRichText(n.subtitle)}</div>` : ''}
        </button>
        <button class="bookmark-btn ${starred ? 'active' : ''}" type="button" data-action="toggle-bookmark" data-bm-id="note:${esc(n.id)}" aria-label="${starred ? 'Убрать конспект из закладок' : 'Добавить конспект в закладки'}" aria-pressed="${starred}">
          ${ICON.bookmark(starred)}
        </button>
      </div>
      ${pct >= 5 ? `<div class="progress-track"><div class="progress-fill" style="transform:scaleX(${Math.min(1, pct / 100)})"></div></div>` : ''}
      <div class="card-footer">
        <span class="card-sub" style="margin:0">${esc(n.sections_count)}\u00a0${pluralRu(n.sections_count, 'раздел', 'раздела', 'разделов')} · ${esc(n.arabic_quotes)}\u00a0${pluralRu(n.arabic_quotes, 'цитата', 'цитаты', 'цитат')}</span>
        <button class="btn-inline btn-inline-primary" type="button" data-action="open-note" data-note-id="${esc(n.id)}">
          ${pct >= 5 && pct < 96 ? 'Продолжить' : 'Читать'}
        </button>
      </div>
    </article>
  `;
}

// ---------- ЭКРАН 1: ГЛАВНАЯ ----------
function renderHome() {
  const publishedCount = DB.courses.filter((c) => c.published).length;
  const cleanedCourses = DB.courses.filter((c) => c.cleaned);
  const resumeCourse = (userState.lastCourse && getCourse(userState.lastCourse)) || getCourse('C0004') || cleanedCourses[0] || DB.courses[0];
  const prog = courseProgress(resumeCourse);
  const nextLesson = (resumeCourse.lessons || []).find((l) => !userState.done[`${resumeCourse.id}:${l.n}`]) || (resumeCourse.lessons || [])[0];
  const resourcesCount = (DB.channels || []).length + (DB.sites || []).length;

  const startRows = START_STEPS.map((st, idx) => {
    const c = getCourse(st.courseId);
    if (!c) return '';
    const cp = courseProgress(c);
    const done = cp.total > 0 && cp.done >= cp.total;
    const edText = c.edition ? formatEdition(c.edition) : '';
    const isShortEd = edText && edText.length <= 12;
    return `
      <button class="group-row" type="button" data-action="open-course" data-course-id="${esc(c.id)}">
        <span class="step-badge ${done ? 'done' : ''}">${done ? ICON.check : idx + 1}</span>
        <div class="card-body-min">
          <div class="card-title">${esc(c.title)}${isShortEd ? `<span class="card-edition">\u00a0·\u00a0${esc(edText)}</span>` : ''}</div>
          ${edText && !isShortEd ? `<div class="card-sub" style="color:var(--text);font-weight:500">${esc(edText)}</div>` : ''}
          <div class="card-sub">${esc(st.hint)}</div>
        </div>
        ${ICON.chevron}
      </button>
    `;
  }).join('');

  const subjectCards = DB.subjects.map((s) => ({
    id: s.id,
    name: SUBJECT_SHORT[s.id] || s.name,
    cnt: DB.courses.filter((c) => c.subject === s.id).length
  })).filter((s) => s.cnt > 0);

  return `
    <section class="home-hero">
      <div class="home-hero-top">
        <span class="hero-kicker">Учебная библиотека</span>
        <span class="hero-basmala" lang="ar" dir="rtl">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</span>
      </div>
      <h1 class="hero-heading">Уроки, книги и конспекты проверенных лекторов</h1>
      <div class="stats-strip">
        <div class="stat-cell">
          <div class="stat-num">${DB.courses.length}</div>
          <div class="stat-label">${pluralRu(DB.courses.length, 'курс', 'курса', 'курсов')}</div>
        </div>
        <div class="stat-cell">
          <div class="stat-num">${DB.books.length}</div>
          <div class="stat-label">${pluralRu(DB.books.length, 'книга', 'книги', 'книг')}\u00a0PDF</div>
        </div>
        <div class="stat-cell">
          <div class="stat-num">${NOTES_INDEX.length}</div>
          <div class="stat-label">${pluralRu(NOTES_INDEX.length, 'конспект', 'конспекта', 'конспектов')}</div>
        </div>
      </div>
    </section>

    <button class="search-trigger" type="button" data-action="open-search">
      ${ICON.search}
      <span>Поиск по курсам, книгам и речи…</span>
    </button>

    <section class="section">
      <div class="section-head">
        <span class="section-title">${prog.done > 0 ? 'Продолжить обучение' : 'Рекомендуемый курс'}</span>
        <span class="chip chip-clean">${publishedCount} в KSFS+</span>
      </div>
      <article class="card">
        <div class="card-row-head">
          <button class="card-body-min" style="border:none;background:transparent;padding:0;text-align:left;cursor:pointer" type="button" data-action="open-course" data-course-id="${esc(resumeCourse.id)}">
            <div class="card-title">${esc(resumeCourse.title)}${resumeCourse.edition ? `<span class="card-edition">\u00a0·\u00a0${esc(formatEdition(resumeCourse.edition))}</span>` : ''}</div>
            <div class="card-sub">${esc(getLecturer(resumeCourse.lecturer).name)}</div>
          </button>
          ${prog.total ? `<span class="chip chip-clean">${prog.done}/${prog.total}</span>` : ''}
        </div>
        <div class="progress-track"><div class="progress-fill" style="transform:scaleX(${prog.pct / 100})"></div></div>
        ${nextLesson ? `
          <div class="card-footer">
            <div class="card-sub" style="margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0">
              ${prog.done > 0 ? 'Дальше: ' : ''}${esc(lessonLabel(nextLesson))}
            </div>
            <button class="btn-inline btn-inline-primary" type="button" data-action="open-lesson" data-course-id="${esc(resumeCourse.id)}" data-lesson-n="${nextLesson.n}">
              ${ICON.play}<span>Слушать</span>
            </button>
          </div>
        ` : ''}
      </article>
    </section>

    <section class="section">
      <div class="section-head">
        <span class="section-title">С чего начать</span>
      </div>
      <div class="group-list">${startRows}</div>
    </section>

    <section class="section">
      <div class="tiles-2">
        <button class="tile-btn" type="button" data-action="open-read-notes">
          ${ICON.bookOpen}
          <div>
            <div class="tile-name">Конспекты</div>
            <div class="tile-cnt">${NOTES_INDEX.length}\u00a0готовых разбора</div>
          </div>
        </button>
        <button class="tile-btn" type="button" data-action="open-resources">
          ${ICON.compass}
          <div>
            <div class="tile-name">Каналы и сайты</div>
            <div class="tile-cnt">${resourcesCount}\u00a0проверенных</div>
          </div>
        </button>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <span class="section-title">Разделы знаний</span>
        <button class="link-btn" type="button" data-action="switch-tab" data-tab="catalog">Весь каталог</button>
      </div>
      <div class="tiles-2">
        ${subjectCards.slice(0, 6).map((s) => `
          <button class="tile-btn" style="min-height:58px" type="button" data-action="open-subject" data-subject-id="${esc(s.id)}">
            <div class="tile-name">${esc(s.name)}</div>
            <div class="tile-cnt">${s.cnt}\u00a0${pluralRu(s.cnt, 'курс', 'курса', 'курсов')}</div>
          </button>
        `).join('')}
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <span class="section-title">Чистый звук в KSFS+ (${cleanedCourses.length})</span>
      </div>
      ${cleanedCourses.map((c) => courseCardHtml(c)).join('')}
    </section>
  `;
}

// ---------- ЭКРАН 2: КАТАЛОГ ----------
function filterByScope(list) {
  if (ui.catalogScope === 'published') return list.filter((c) => c.published);
  if (ui.catalogScope === 'cleaned') return list.filter((c) => c.cleaned);
  return list;
}

function activeCatalogFilterCount() {
  return (ui.catalogScope !== 'all' ? 1 : 0) + (ui.selectedSubject ? 1 : 0);
}

function renderCatalog() {
  const scoped = filterByScope(DB.courses);
  const filtCnt = activeCatalogFilterCount();

  let body = '';
  if (ui.catalogMode === 'subjects') {
    const list = ui.selectedSubject === '_none'
      ? scoped.filter((c) => !c.subject)
      : ui.selectedSubject
        ? scoped.filter((c) => c.subject === ui.selectedSubject)
        : scoped;
    const sorted = [...list].sort((a, b) => (b.cleaned - a.cleaned) || (b.published - a.published) || a.title.localeCompare(b.title, 'ru'));
    const shown = sorted.slice(0, ui.catalogLimit);
    const subjLabel = ui.selectedSubject
      ? (ui.selectedSubject === '_none' ? 'Общие' : (SUBJECT_SHORT[ui.selectedSubject] || getSubject(ui.selectedSubject).name))
      : '';
    const scopeLabel = ui.catalogScope === 'cleaned' ? 'Чистый звук' : (ui.catalogScope === 'published' ? 'В KSFS+' : '');

    body = `
      <div class="toolbar-row">
        <button class="filter-trigger-btn ${filtCnt ? 'has-filters' : ''}" type="button" data-action="open-filter-sheet">
          ${ICON.filter}<span>Фильтры</span>
          ${filtCnt ? `<span class="filter-badge">${filtCnt}</span>` : ''}
        </button>
        ${scopeLabel ? `<span class="chip chip-clean">${esc(scopeLabel)}</span>` : ''}
        ${subjLabel ? `<span class="chip chip-in">${esc(subjLabel)}</span>` : ''}
        ${filtCnt ? '<button class="clear-btn" type="button" data-action="reset-catalog-filters">Сбросить</button>' : ''}
        <span class="more-meta" style="margin-left:auto">${sorted.length}\u00a0${pluralRu(sorted.length, 'курс', 'курса', 'курсов')}</span>
      </div>
      ${sorted.length ? `
        <div class="section">${shown.map((c) => courseCardHtml(c, { showAuthor: true })).join('')}</div>
        ${shown.length < sorted.length ? `
          <div class="more-wrap">
            <div class="more-meta">Показано ${shown.length} из ${sorted.length}</div>
            <button class="btn-secondary" type="button" data-action="more-catalog">Показать ещё ${Math.min(PAGE_SIZE, sorted.length - shown.length)}</button>
          </div>
        ` : ''}
      ` : emptyStateHtml('По этим фильтрам курсов нет', 'Попробуйте снять ограничение по предмету или готовности.', 'reset-catalog-filters', 'Сбросить фильтры')}
    `;
  } else if (ui.catalogMode === 'lecturers') {
    const items = DB.lecturers.map((l) => {
      const cnt = scoped.filter((c) => c.lecturer === l.id).length;
      const allCnt = DB.courses.filter((c) => c.lecturer === l.id).length;
      if (ui.catalogScope !== 'all' && cnt === 0) return '';
      return `
        <button class="group-row" type="button" data-action="open-lecturer" data-lecturer-id="${esc(l.id)}">
          <div class="card-body-min">
            <div class="card-title">${esc(l.name)}</div>
            <div class="meta-chips" style="margin-top:5px">
              <span class="chip">${ui.catalogScope === 'all' ? `${allCnt}\u00a0${pluralRu(allCnt, 'курс', 'курса', 'курсов')}` : `${cnt} из ${allCnt}`}</span>
              ${l.tazkiya && l.tazkiya.length ? `<span class="tazkiya-badge">${ICON.shield} Тазкия</span>` : ''}
            </div>
          </div>
          ${ICON.chevron}
        </button>
      `;
    }).filter(Boolean).join('');

    body = `
      <div class="toolbar-row">
        <button class="filter-trigger-btn ${ui.catalogScope !== 'all' ? 'has-filters' : ''}" type="button" data-action="open-filter-sheet">
          ${ICON.filter}<span>Готовность</span>
          ${ui.catalogScope !== 'all' ? '<span class="filter-badge">1</span>' : ''}
        </button>
      </div>
      ${items ? `<div class="group-list">${items}</div>` : emptyStateHtml('Лекторов не найдено', 'Сбросьте фильтр готовности.', 'reset-catalog-filters', 'Показать всех')}
    `;
  } else {
    body = `
      <div class="search-input-wrap">
        ${ICON.search}
        <label class="hidden" for="azFilterInput">Фильтр книг по названию</label>
        <input id="azFilterInput" class="search-input" type="search" value="${esc(ui.azFilterText)}" placeholder="Отфильтровать курсы А–Я…" aria-label="Отфильтровать курсы А–Я" enterkeyhint="search" />
        ${ui.azFilterText ? '<button class="clear-btn" type="button" data-action="clear-az">Сброс</button>' : ''}
      </div>
      <div id="azListBox" class="section">${renderAzGroupsHtml()}</div>
    `;
  }

  return `
    <div class="segmented" role="tablist" aria-label="Режим каталога">
      <button class="seg-btn ${ui.catalogMode === 'subjects' ? 'active' : ''}" type="button" data-action="set-catalog-mode" data-mode="subjects" role="tab" aria-selected="${ui.catalogMode === 'subjects'}">Предметы</button>
      <button class="seg-btn ${ui.catalogMode === 'lecturers' ? 'active' : ''}" type="button" data-action="set-catalog-mode" data-mode="lecturers" role="tab" aria-selected="${ui.catalogMode === 'lecturers'}">Лекторы</button>
      <button class="seg-btn ${ui.catalogMode === 'booksAZ' ? 'active' : ''}" type="button" data-action="set-catalog-mode" data-mode="booksAZ" role="tab" aria-selected="${ui.catalogMode === 'booksAZ'}">Курсы А–Я</button>
    </div>
    ${body}
  `;
}

function renderAzGroupsHtml() {
  const scoped = filterByScope(DB.courses);
  const expanded = expandQuery(ui.azFilterText);
  const groups = {};
  scoped.forEach((c) => {
    if (expanded.length && !matchesExpanded(`${c.title} ${c.author || ''} ${getLecturer(c.lecturer).name}`, expanded)) return;
    if (!groups[c.title]) groups[c.title] = [];
    groups[c.title].push(c);
  });
  const titles = Object.keys(groups).sort((a, b) => a.replace(/^[«"\s]+/, '').localeCompare(b.replace(/^[«"\s]+/, ''), 'ru'));
  if (!titles.length) return emptyStateHtml('Подходящих курсов не найдено', 'Попробуйте другое слово или сбросьте фильтр.', 'clear-az', 'Очистить поиск');

  const shown = titles.slice(0, ui.azLimit);
  const cards = shown.map((t) => {
    const items = groups[t];
    return `
      <div class="group-list">
        <div class="group-head">
          <div class="card-title">${esc(t)}</div>
          ${items[0].author ? `<div class="card-sub">${esc(items[0].author)}</div>` : ''}
        </div>
        ${items.map((c) => `
          <button class="group-row" type="button" data-action="open-course" data-course-id="${esc(c.id)}">
            <div class="card-body-min">
              <div style="font-size:14px;font-weight:600">${esc(getLecturer(c.lecturer).name)}${c.edition ? `\u00a0·\u00a0${esc(formatEdition(c.edition))}` : ''}</div>
              <div class="card-sub">${c.cleaned ? 'Чистый звук в KSFS+' : c.published ? 'В KSFS+' : 'В канале лектора'}${c.lessons_count ? ` · ${c.lessons_count}\u00a0${lessonsWord(c.lessons_count, c.unit)}` : ''}</div>
            </div>
            ${ICON.chevron}
          </button>
        `).join('')}
      </div>
    `;
  }).join('');

  return cards + (shown.length < titles.length ? `
    <div class="more-wrap">
      <div class="more-meta">Показано ${shown.length} из ${titles.length} названий</div>
      <button class="btn-secondary" type="button" data-action="more-az">Показать ещё ${Math.min(PAGE_SIZE, titles.length - shown.length)}</button>
    </div>
  ` : '');
}

// ---------- ЭКРАН 3: ЧТЕНИЕ (КОНСПЕКТЫ + КНИГИ PDF) ----------
function renderRead() {
  let body = '';
  if (ui.readTab === 'notes') {
    body = NOTES_INDEX.length
      ? `<div class="section">${NOTES_INDEX.map(noteCardHtml).join('')}</div>`
      : emptyStateHtml('Конспекты скоро появятся', 'Готовые матны и шархи из библиотеки будут добавляться сюда.', 'set-read-tab', 'Открыть книги PDF');
  } else {
    const sections = ['Все', ...new Set(DB.books.map((b) => b.section))];
    body = `
      <div class="search-input-wrap">
        ${ICON.search}
        <input id="bookFilterInput" class="search-input" type="search" value="${esc(ui.bookFilterText)}" placeholder="Найти книгу или автора…" aria-label="Найти книгу или автора" enterkeyhint="search" />
        ${ui.bookFilterText ? '<button class="clear-btn" type="button" data-action="clear-books">Сброс</button>' : ''}
      </div>
      <div class="pills-wrap">
        <div class="pills-row">
          ${sections.map((sec) => {
            const cnt = sec === 'Все' ? DB.books.length : DB.books.filter((b) => b.section === sec).length;
            return `<button class="pill ${ui.selectedBookSection === sec ? 'active' : ''}" type="button" data-action="select-book-sec" data-sec="${esc(sec)}">${esc(sec)} (${cnt})</button>`;
          }).join('')}
        </div>
      </div>
      <div id="booksListBox" class="section">${renderBooksListHtml()}</div>
    `;
  }

  return `
    <div class="segmented segmented-2" role="tablist" aria-label="Раздел чтения">
      <button class="seg-btn ${ui.readTab === 'notes' ? 'active' : ''}" type="button" data-action="set-read-tab" data-tab="notes" role="tab" aria-selected="${ui.readTab === 'notes'}">Конспекты (${NOTES_INDEX.length})</button>
      <button class="seg-btn ${ui.readTab === 'books' ? 'active' : ''}" type="button" data-action="set-read-tab" data-tab="books" role="tab" aria-selected="${ui.readTab === 'books'}">Книги PDF (${DB.books.length})</button>
    </div>
    ${body}
  `;
}

function renderBooksListHtml() {
  const expanded = expandQuery(ui.bookFilterText);
  const filtered = DB.books.filter((b) => {
    if (ui.selectedBookSection !== 'Все' && b.section !== ui.selectedBookSection) return false;
    return matchesExpanded(`${b.title} ${b.by} ${b.section}`, expanded);
  });
  if (!filtered.length) return emptyStateHtml('Книги не найдены', 'Попробуйте другое слово или раздел.', 'clear-books', 'Сбросить фильтр');

  const shown = filtered.slice(0, ui.booksLimit);
  return shown.map((b) => {
    const starred = userState.bookmarks.includes(b.id);
    return `
      <article class="card">
        <div class="card-row-head">
          <div style="display:flex;gap:10px;min-width:0;flex:1">
            <div class="play-circle" style="border-radius:10px;margin-top:2px">${ICON.doc}</div>
            <div class="card-body-min">
              <div class="card-title">${esc(b.title)}</div>
              <div class="card-sub">${esc(b.by ? `${b.by} · ${b.section}` : b.section)}</div>
            </div>
          </div>
          <button class="bookmark-btn ${starred ? 'active' : ''}" type="button" data-action="toggle-bookmark" data-bm-id="${esc(b.id)}" aria-label="${starred ? 'Убрать из закладок' : 'Добавить в закладки'}" aria-pressed="${starred}">
            ${ICON.bookmark(starred)}
          </button>
        </div>
        <div class="meta-chips">
          <button class="btn-inline btn-inline-primary" type="button" data-action="open-ext" data-url="${esc(b.url)}">
            <span>Открыть PDF в Telegram</span>${ICON.ext}
          </button>
        </div>
      </article>
    `;
  }).join('') + (shown.length < filtered.length ? `
    <div class="more-wrap">
      <div class="more-meta">Показано ${shown.length} из ${filtered.length} книг</div>
      <button class="btn-secondary" type="button" data-action="more-books">Показать ещё ${Math.min(PAGE_SIZE, filtered.length - shown.length)}</button>
    </div>
  ` : '');
}

// ---------- ЭКРАН 4: МОЁ (ПРОГРЕСС, ЗАМЕТКИ, ЗАКЛАДКИ, РЕСУРСЫ, НАСТРОЙКИ) ----------
function renderMy() {
  const activeCourses = DB.courses.filter((c) => courseProgress(c).done > 0);
  const readingNotes = NOTES_INDEX.filter((n) => (userState.readPos[n.id]?.pct || 0) >= 0.05);
  const savedNotes = getAllSavedNotes();
  const favCourses = DB.courses.filter((c) => userState.bookmarks.includes(c.id));
  const favNotes = NOTES_INDEX.filter((n) => userState.bookmarks.includes(`note:${n.id}`));
  const favBooks = DB.books.filter((b) => userState.bookmarks.includes(b.id));
  const canAddHome = Boolean(isInTelegram && tg && typeof tg.addToHomeScreen === 'function');
  const isDark = document.documentElement.classList.contains('dark');
  const resourcesCount = (DB.channels || []).length + (DB.sites || []).length;

  return `
    <section class="section">
      <div class="section-head"><span class="section-title">Мой прогресс (${activeCourses.length + readingNotes.length})</span></div>
      ${(activeCourses.length || readingNotes.length) ? `
        ${activeCourses.map((c) => {
          const p = courseProgress(c);
          return `
            <button class="card card-interactive" type="button" data-action="open-course" data-course-id="${esc(c.id)}">
              <div class="card-footer">
                <div class="card-title" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0">${esc(c.title)}</div>
                <span class="chip chip-clean">${p.done}/${p.total}</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="transform:scaleX(${p.pct / 100})"></div></div>
            </button>
          `;
        }).join('')}
        ${readingNotes.map((n) => {
          const pct = Math.round((userState.readPos[n.id]?.pct || 0) * 100);
          return `
            <button class="card card-interactive" type="button" data-action="open-note" data-note-id="${esc(n.id)}">
              <div class="card-footer">
                <div class="card-title" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0">${esc(n.title)}</div>
                <span class="chip chip-note">${pct}%</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="transform:scaleX(${Math.min(1, pct / 100)})"></div></div>
            </button>
          `;
        }).join('')}
      ` : emptyStateHtml('Прогресс пока пуст', 'Отмечайте пройденные уроки галочкой или откройте первый конспект.', 'open-course-c0004', 'Открыть первый курс')}
    </section>

    <section class="section">
      <div class="section-head"><span class="section-title">Мои заметки (${savedNotes.length})</span></div>
      ${savedNotes.length ? savedNotes.map((item) => {
        const c = getCourse(item.courseId);
        const lTitle = item.lessonKey === '_c'
          ? 'Заметка к курсу'
          : `Урок ${item.lessonKey}`;
        return `
          <article class="card">
            <div class="card-row-head">
              <div class="card-body-min">
                <div class="card-title">${esc(c ? c.title : item.courseId)}</div>
                <div class="card-sub">${esc(lTitle)}</div>
              </div>
              <button class="btn-inline" type="button" data-action="edit-note" data-course-id="${esc(item.courseId)}" data-lesson-key="${esc(item.lessonKey)}">${ICON.note}<span>Править</span></button>
            </div>
            <div class="note-preview">${esc(item.text)}</div>
          </article>
        `;
      }).join('') : `
        <div class="card">
          <div class="card-sub" style="margin:0">Записывайте личные выводы и вопросы прямо внутри курса или урока — они сохранятся в облаке Telegram.</div>
        </div>
      `}
    </section>

    <section class="section">
      <div class="section-head"><span class="section-title">Закладки (${favCourses.length + favNotes.length + favBooks.length})</span></div>
      ${favNotes.map(noteCardHtml).join('')}
      ${favCourses.map((c) => courseCardHtml(c)).join('')}
      ${favBooks.map((b) => `
        <article class="card">
          <div class="card-footer">
            <div class="card-body-min">
              <div class="card-title">${esc(b.title)}</div>
              <div class="card-sub">Книга PDF · ${esc(b.section)}</div>
            </div>
            <button class="btn-inline btn-inline-primary" type="button" data-action="open-ext" data-url="${esc(b.url)}">PDF</button>
          </div>
        </article>
      `).join('')}
      ${(!favCourses.length && !favNotes.length && !favBooks.length) ? emptyStateHtml('Закладок пока нет', 'Нажмите значок закладки на нужном курсе, книге или конспекте.', 'switch-tab-catalog', 'Открыть каталог') : ''}
    </section>

    <section class="section">
      <div class="section-head"><span class="section-title">Полезное и настройки</span></div>
      <div class="group-list">
        <button class="group-row" type="button" data-action="open-resources">
          <div class="card-body-min">
            <div class="card-title">Полезные каналы и сайты</div>
            <div class="card-sub">${resourcesCount} проверенных источников</div>
          </div>
          ${ICON.chevron}
        </button>
        <div class="group-row" style="cursor:default">
          <div class="card-body-min">
            <div class="card-title">Размер шрифта в читалке</div>
            <div class="card-sub">Текущий: ${userState.prefs.fontSize} px</div>
          </div>
          <div class="segmented segmented-compact" role="group" aria-label="Размер шрифта в читалке">
            ${[15, 17, 19].map((sz) => `<button class="seg-btn ${userState.prefs.fontSize === sz ? 'active' : ''}" type="button" data-action="set-font-size" data-font-size="${sz}">${sz}</button>`).join('')}
          </div>
        </div>
        <button class="group-row" type="button" data-action="open-ext" data-url="https://t.me/kkssffss/188">
          <div class="card-body-min">
            <div class="card-title">Группа KSFS+ в Telegram</div>
            <div class="card-sub">Фоновый плеер и текстовое меню</div>
          </div>
          ${ICON.ext}
        </button>
        ${canAddHome ? `
          <button class="group-row" type="button" data-action="add-home-shortcut">
            <div class="card-body-min">
              <div class="card-title">Добавить на экран телефона</div>
              <div class="card-sub">Быстрый запуск без поиска чата</div>
            </div>
            ${ICON.chevron}
          </button>
        ` : ''}
        ${!isInTelegram ? `
          <button class="group-row" type="button" data-action="toggle-preview-theme">
            <div class="card-body-min">
              <div class="card-title">Тема оформления</div>
              <div class="card-sub">Сейчас ${isDark ? 'тёмная' : 'светлая'} (в Telegram подстраивается сама)</div>
            </div>
            ${ICON.sunMoon}
          </button>
        ` : ''}
      </div>
    </section>
  `;
}

// ---------- ЭКРАН 5: ПОЛЕЗНЫЕ КАНАЛЫ И САЙТЫ ----------
function renderResources() {
  const list = ui.resTab === 'channels' ? (DB.channels || []) : (DB.sites || []);
  const groups = ['Все', ...new Set(list.map((x) => x.group).filter(Boolean))];
  if (!groups.includes(ui.resGroup)) ui.resGroup = 'Все';

  return `
    <div class="segmented segmented-2" role="tablist" aria-label="Тип источников">
      <button class="seg-btn ${ui.resTab === 'channels' ? 'active' : ''}" type="button" data-action="set-res-tab" data-tab="channels" role="tab" aria-selected="${ui.resTab === 'channels'}">Каналы (${(DB.channels || []).length})</button>
      <button class="seg-btn ${ui.resTab === 'sites' ? 'active' : ''}" type="button" data-action="set-res-tab" data-tab="sites" role="tab" aria-selected="${ui.resTab === 'sites'}">Сайты (${(DB.sites || []).length})</button>
    </div>
    <div class="search-input-wrap">
      ${ICON.search}
      <input id="resFilterInput" class="search-input" type="search" value="${esc(ui.resQuery)}" placeholder="Найти канал или сайт…" aria-label="Найти канал или сайт" enterkeyhint="search" />
      ${ui.resQuery ? '<button class="clear-btn" type="button" data-action="clear-res">Сброс</button>' : ''}
    </div>
    <div class="pills-wrap">
      <div class="pills-row">
        ${groups.map((g) => `<button class="pill ${ui.resGroup === g ? 'active' : ''}" type="button" data-action="set-res-group" data-group="${esc(g)}">${esc(g)}</button>`).join('')}
      </div>
    </div>
    <div id="resListBox" class="section">${renderResourcesListHtml()}</div>
  `;
}

function renderResourcesListHtml() {
  const list = ui.resTab === 'channels' ? (DB.channels || []) : (DB.sites || []);
  const expanded = expandQuery(ui.resQuery);
  const filtered = list.filter((x) => {
    if (ui.resGroup !== 'Все' && x.group !== ui.resGroup) return false;
    return matchesExpanded(`${x.name} ${x.note || ''} ${x.user || ''} ${x.url || ''} ${x.group || ''}`, expanded);
  });
  if (!filtered.length) return emptyStateHtml('Источники не найдены', 'Сбросьте поиск или выберите другую группу.', 'clear-res', 'Сбросить фильтр');

  return `<div class="group-list">${filtered.map((x) => {
    const href = x.url || (x.user ? `https://t.me/${x.user}` : '');
    const sub = [x.note, x.user ? `@${x.user}` : ''].filter(Boolean).join(' · ');
    return `
      <button class="group-row" type="button" data-action="open-ext" data-url="${esc(href)}">
        <div class="card-body-min">
          <div class="card-title">${esc(x.name)}</div>
          ${sub ? `<div class="card-sub">${esc(sub)}</div>` : ''}
        </div>
        ${ICON.ext}
      </button>
    `;
  }).join('')}</div>`;
}

// ---------- ЭКРАН 6: УМНЫЙ ПОИСК ----------
function renderSearch() {
  const hints = [
    ['шахада', 'шахада'],
    ['усеймин', 'Усеймин'],
    ['таухид', 'таухид'],
    ['кадариты', 'кадариты (речь)'],
    ['три основы', 'три основы']
  ];
  return `
    <div class="search-input-wrap">
      ${ICON.search}
      <input id="searchInput" class="search-input" type="search" value="${esc(ui.searchQuery)}" placeholder="Курс, конспект, книга или слово из речи…" aria-label="Поиск по всей библиотеке" enterkeyhint="search" />
      ${ui.searchQuery ? '<button class="clear-btn" type="button" data-action="clear-search">Сброс</button>' : ''}
    </div>
    <div class="pills-wrap">
      <div class="pills-row">
        ${hints.map(([val, lbl]) => `<button class="pill" type="button" data-action="set-search-hint" data-query="${esc(val)}">${esc(lbl)}</button>`).join('')}
      </div>
    </div>
    <div class="pills-wrap">
      <div class="pills-row">
        ${[
          ['all', 'Всё'],
          ['notes', 'Конспекты'],
          ['courses', 'Курсы'],
          ['speech', 'Речь'],
          ['books', 'Книги']
        ].map(([sc, lbl]) => `<button class="pill ${ui.searchScope === sc ? 'active' : ''}" type="button" data-action="set-search-scope" data-scope="${sc}">${lbl}</button>`).join('')}
      </div>
    </div>
    <div id="searchResultsBox" class="section">${renderSearchResultsHtml()}</div>
  `;
}

function renderSearchResultsHtml() {
  const expanded = expandQuery(ui.searchQuery);
  if (!expanded.length) {
    return `
      <div class="card">
        <div class="card-title">Поиск по курсам, конспектам и речи</div>
        <div class="card-sub" style="margin:0">
          Понимает синонимы («Усеймин» и «Усаймин», «таухид» и «единобожие», «рия» и «показуха»). Находит конспекты, книги PDF, таймкоды и расшифровки речи (${TRANSCRIPTS.files}\u00a0ур., ${TRANSCRIPTS.chunks.length}\u00a0фрагм.).
        </div>
      </div>
    `;
  }

  const foundNotes = (ui.searchScope === 'all' || ui.searchScope === 'notes')
    ? NOTES_INDEX.filter((n) => matchesExpanded(`${n.title} ${n.subtitle || ''} ${n.search_blob || ''}`, expanded))
    : [];

  const foundCourses = (ui.searchScope === 'all' || ui.searchScope === 'courses')
    ? DB.courses.filter((c) => matchesExpanded(`${c.title} ${c.author || ''} ${getLecturer(c.lecturer).name} ${getSubject(c.subject).name}`, expanded))
    : [];

  const foundTc = [];
  const foundSpeech = [];
  if (ui.searchScope === 'all' || ui.searchScope === 'speech') {
    DB.courses.forEach((c) => {
      (c.lessons || []).forEach((l) => {
        if (matchesExpanded(`${l.title || ''} ${(l.tc || []).join(' ')}`, expanded)) {
          foundTc.push({ c, l, matchedTc: (l.tc || []).filter((t) => matchesExpanded(t, expanded)) });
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

  const foundBooks = (ui.searchScope === 'all' || ui.searchScope === 'books')
    ? DB.books.filter((b) => matchesExpanded(`${b.title} ${b.by} ${b.section}`, expanded))
    : [];

  const total = foundNotes.length + foundCourses.length + foundTc.length + foundSpeech.length + foundBooks.length;
  if (!total) {
    return emptyStateHtml(`По запросу «${ui.searchQuery}» ничего не нашлось`, 'Попробуйте более короткое слово или синоним.', 'clear-search', 'Очистить поиск');
  }

  let html = '';
  if (foundNotes.length) {
    html += `<div class="section-head"><span class="section-title">Конспекты (${foundNotes.length})</span></div>` + foundNotes.map(noteCardHtml).join('');
  }
  if (foundSpeech.length) {
    html += `<div class="section-head"><span class="section-title">В расшифровках речи (${foundSpeech.length})</span></div>`
      + foundSpeech.slice(0, 8).map(({ c, ch }) => `
        <button class="card card-interactive" type="button" data-action="open-lesson" data-course-id="${esc(c.id)}" data-lesson-n="${ch.n}" data-ts="${esc(ch.ts)}">
          <div class="card-footer">
            <div class="card-title" style="font-size:14px">${esc(c.title)} · Урок ${ch.n}</div>
            <span class="chip chip-clean">${esc(ch.ts)}</span>
          </div>
          <div class="excerpt-box">${highlightText(smartExcerpt(ch.t, expanded), expanded)}</div>
          <div class="card-sub" style="margin:0">${esc(getLecturer(c.lecturer).name)}</div>
        </button>
      `).join('');
  }
  if (foundTc.length) {
    html += `<div class="section-head"><span class="section-title">Уроки и таймкоды (${foundTc.length})</span></div>`
      + foundTc.slice(0, 12).map(({ c, l, matchedTc }) => `
        <button class="card card-interactive" type="button" data-action="open-lesson" data-course-id="${esc(c.id)}" data-lesson-n="${l.n}">
          <div class="card-title" style="font-size:14px">${esc(lessonLabel(l))}</div>
          <div class="card-sub" style="margin:0">${esc(c.title)} · ${esc(getLecturer(c.lecturer).name)}</div>
          ${matchedTc.length ? `<div class="excerpt-box">${matchedTc.slice(0, 3).map((t) => highlightText(t.replace(' – ', ' '), expanded)).join('<br>')}</div>` : ''}
        </button>
      `).join('');
  }
  if (foundCourses.length) {
    html += `<div class="section-head"><span class="section-title">Курсы (${foundCourses.length})</span></div>`
      + foundCourses.slice(0, 25).map((c) => courseCardHtml(c, { showAuthor: true })).join('');
  }
  if (foundBooks.length) {
    html += `<div class="section-head"><span class="section-title">Книги PDF (${foundBooks.length})</span></div>`
      + foundBooks.slice(0, 15).map((b) => `
        <button class="card card-interactive" type="button" data-action="open-ext" data-url="${esc(b.url)}">
          <div class="card-footer">
            <div class="card-body-min">
              <div class="card-title" style="font-size:14px">${highlightText(b.title, expanded)}</div>
              <div class="card-sub">${esc(b.by ? `${b.by} · ${b.section}` : b.section)}</div>
            </div>
            ${ICON.ext}
          </div>
        </button>
      `).join('');
  }
  return html;
}

// ---------- ЭКРАН 7: КАРТОЧКА КУРСА ----------
function renderCourseDetail(id) {
  const c = getCourse(id);
  if (!c) return emptyStateHtml('Курс не найден', 'Вернитесь в каталог и выберите другой курс.', 'switch-tab-catalog', 'В каталог');
  const lec = getLecturer(c.lecturer);
  const prog = courseProgress(c);
  const starred = userState.bookmarks.includes(c.id);
  const hasTranscript = TRANSCRIPTS.chunks.some((ch) => ch.c === c.id);
  const relatedNotes = NOTES_INDEX.filter((n) => (n.related_courses || []).includes(c.id));
  const courseNoteText = getNoteText(c.id, '_c');

  const extLinks = [
    c.notes_url ? `<button class="btn-inline" type="button" data-action="open-ext" data-url="${esc(c.notes_url)}">Внешние заметки ${ICON.ext}</button>` : '',
    c.text_url ? `<button class="btn-inline" type="button" data-action="open-ext" data-url="${esc(c.text_url)}">Текст книги ${ICON.ext}</button>` : '',
    c.archive_url ? `<button class="btn-inline" type="button" data-action="open-ext" data-url="${esc(c.archive_url)}">Архив курса ${ICON.ext}</button>` : '',
    c.card_url ? `<button class="btn-inline" type="button" data-action="open-ext" data-url="${esc(c.card_url)}">Карточка в KSFS+ ${ICON.ext}</button>` : ''
  ].filter(Boolean);

  return `
    <section class="card">
      <div class="card-row-head">
        <div class="card-body-min">
          <h1 class="card-title card-title-lg" style="margin:0">${esc(c.title)}</h1>
          ${c.author ? `<div class="card-sub">${esc(c.author)}</div>` : ''}
        </div>
        <button class="bookmark-btn ${starred ? 'active' : ''}" type="button" data-action="toggle-bookmark" data-bm-id="${esc(c.id)}" aria-label="${starred ? 'Убрать из закладок' : 'Добавить в закладки'}" aria-pressed="${starred}">
          ${ICON.bookmark(starred)}
        </button>
      </div>

      <button class="lecturer-bar" type="button" data-action="open-lecturer" data-lecturer-id="${esc(lec.id)}">
        <div class="card-body-min">
          <div class="card-sub" style="margin:0">Лектор</div>
          <div style="font-size:14px;font-weight:600">${esc(lec.name)}</div>
        </div>
        ${lec.tazkiya && lec.tazkiya.length ? `<span class="tazkiya-badge">${ICON.shield} Тазкия</span>` : ICON.chevron}
      </button>

      <div class="meta-chips">
        ${c.cleaned ? '<span class="chip chip-clean">Чистый звук</span>' : c.published ? '<span class="chip chip-in">В KSFS+</span>' : '<span class="chip">В канале лектора</span>'}
        <span class="chip">${esc(SUBJECT_SHORT[c.subject] || getSubject(c.subject).name)}</span>
        ${c.edition ? `<span class="chip">${esc(formatEdition(c.edition))}</span>` : ''}
        ${c.year ? `<span class="chip">${esc(c.year)}</span>` : ''}
        ${c.lessons_count ? `<span class="chip">${c.lessons_count}\u00a0${lessonsWord(c.lessons_count, c.unit)}</span>` : ''}
        ${hasTranscript ? '<span class="chip chip-clean">Поиск по речи</span>' : ''}
      </div>

      ${c.published && prog.total ? `
        <div style="display:flex;flex-direction:column;gap:6px">
          <div class="card-footer">
            <span class="card-sub" style="margin:0">Прогресс по курсу</span>
            <span style="font-size:12px;font-weight:700;color:var(--accent);font-variant-numeric:tabular-nums">${prog.done} из ${prog.total}</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="transform:scaleX(${prog.pct / 100})"></div></div>
        </div>
      ` : ''}

      ${extLinks.length ? `<div class="links-grid">${extLinks.join('')}</div>` : ''}
    </section>

    ${relatedNotes.length ? `
      <section class="section">
        <div class="section-head"><span class="section-title">Конспекты к курсу (${relatedNotes.length})</span></div>
        <div class="group-list">
          ${relatedNotes.map((n) => `
            <button class="group-row" type="button" data-action="open-note" data-note-id="${esc(n.id)}">
              <div class="card-body-min">
                <div class="card-title">${esc(n.title)}</div>
                <div class="card-sub">${esc(n.kind_label)} · ~${n.read_minutes}\u00a0мин</div>
              </div>
              ${ICON.chevron}
            </button>
          `).join('')}
        </div>
      </section>
    ` : ''}

    <section class="card">
      <div class="card-footer">
        <div class="card-body-min">
          <div class="card-title">Моя заметка к курсу</div>
          <div class="card-sub">${courseNoteText ? 'Сохранена в облаке Telegram' : 'Выводы, вопросы, ссылки для повторения'}</div>
        </div>
        <button class="btn-inline" type="button" data-action="edit-note" data-course-id="${esc(c.id)}" data-lesson-key="_c">
          ${ICON.note}<span>${courseNoteText ? 'Править' : 'Добавить'}</span>
        </button>
      </div>
      ${courseNoteText ? `<div class="note-preview">${esc(courseNoteText)}</div>` : ''}
    </section>

    ${c.published && c.lessons && c.lessons.length ? `
      <section class="section">
        <div class="section-head">
          <span class="section-title">Уроки (${c.lessons.length})</span>
          <span class="card-sub" style="margin:0">Галочка — пройдено</span>
        </div>
        ${c.lessons.map((l) => {
          const done = Boolean(userState.done[`${c.id}:${l.n}`]);
          const hasLNote = Boolean(getNoteText(c.id, String(l.n)));
          return `
            <div class="lesson-row">
              <div class="lesson-row-top">
                <button class="check-btn ${done ? 'done' : ''}" type="button" data-action="toggle-lesson-done" data-course-id="${esc(c.id)}" data-lesson-n="${l.n}" aria-label="${done ? 'Снять отметку с урока' : 'Отметить урок пройденным'}" aria-pressed="${done}">
                  ${ICON.check}
                </button>
                <button class="lesson-open-btn" type="button" data-action="open-lesson" data-course-id="${esc(c.id)}" data-lesson-n="${l.n}">
                  <div class="card-body-min">
                    <div class="lesson-title ${done ? 'done' : ''}">${esc(lessonLabel(l))}</div>
                    ${hasLNote ? '<div class="card-sub" style="color:var(--accent);font-weight:600">Есть ваша заметка</div>' : ''}
                  </div>
                  <span class="play-circle" aria-hidden="true">${ICON.play}</span>
                </button>
              </div>
              ${l.tc && l.tc.length ? `
                <div class="tc-list">
                  ${l.tc.slice(0, 4).map((t) => `<div class="tc-line">${esc(t.replace(' – ', ' '))}</div>`).join('')}
                  ${l.tc.length > 4 ? `<div class="tc-line">и ещё ${l.tc.length - 4}\u00a0${pluralRu(l.tc.length - 4, 'таймкод', 'таймкода', 'таймкодов')}…</div>` : ''}
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </section>
    ` : `
      <section class="card">
        <div class="card-title">Курс пока в канале лектора</div>
        <div class="card-sub" style="margin:0">Этот курс стоит в очереди на очистку звука и перенос в KSFS+. Пока его можно открыть в исходном канале.</div>
        ${c.source_url ? `<button class="btn-primary" type="button" data-action="open-ext" data-url="${esc(c.source_url)}"><span>Открыть в канале лектора</span>${ICON.ext}</button>` : ''}
      </section>
    `}
  `;
}

// ---------- ЭКРАН 8: ЛЕКТОР ----------
function renderLecturerDetail(id) {
  const lec = getLecturer(id);
  const mine = DB.courses.filter((c) => c.lecturer === id)
    .sort((a, b) => (b.cleaned - a.cleaned) || (b.published - a.published) || a.title.localeCompare(b.title, 'ru'));

  return `
    <section class="card">
      <div>
        <h1 class="card-title card-title-lg" style="margin:0">${esc(lec.name)}</h1>
        <div class="card-sub">В каталоге KSFS+: ${mine.length}\u00a0${pluralRu(mine.length, 'курс', 'курса', 'курсов')}</div>
      </div>
      ${lec.tazkiya && lec.tazkiya.length ? `
        <div class="excerpt-box" style="display:flex;flex-direction:column;gap:8px">
          <div class="tazkiya-badge">${ICON.shield} Тазкия (рекомендации)</div>
          ${lec.tazkiya.map((t) => `
            <div style="display:flex;flex-direction:column;gap:2px">
              <div style="font-size:13px">${esc(t.what)}</div>
              <button class="link-btn" style="align-self:flex-start;margin:0;padding:0" type="button" data-action="open-ext" data-url="${esc(t.link)}">Открыть источник →</button>
            </div>
          `).join('')}
        </div>
      ` : `<div class="excerpt-box" style="color:var(--muted)">Тазкия ${esc(lec.tazkiya_status || 'в источниках папки пока не найдена')}.</div>`}
      ${lec.channel ? `<button class="btn-secondary" type="button" data-action="open-ext" data-url="${esc(lec.channel)}"><span>Канал лектора</span>${ICON.ext}</button>` : ''}
    </section>

    <section class="section">
      <div class="section-head"><span class="section-title">Курсы (${mine.length})</span></div>
      ${mine.map((c) => courseCardHtml(c, { hideLecturer: true, showAuthor: true })).join('')}
    </section>
  `;
}

// ---------- ЭКРАН 9: ЧИТАЛКА КОНСПЕКТА ----------
function renderNoteReader(note) {
  const rp = userState.readPos[note.id];
  const pct = rp ? Math.round((rp.pct || 0) * 100) : 0;
  const showResume = !activeNoteBannerDismissed && rp && rp.y > 240 && pct < 96;

  return `
    <article class="reader-body">
      <header class="reader-header-block">
        <div class="meta-chips">
          <span class="chip chip-note">${esc(note.kind_label)}</span>
          <span class="chip">~${note.read_minutes}\u00a0мин чтения</span>
          ${note.footnotes && note.footnotes.length ? `<span class="chip">${note.footnotes.length}\u00a0${pluralRu(note.footnotes.length, 'сноска', 'сноски', 'сносок')}</span>` : ''}
        </div>
        <h1 class="reader-h1">${formatRichText(note.full_title || note.title)}</h1>
        ${note.subtitle ? `<p class="reader-subtitle">${formatRichText(note.subtitle)}</p>` : ''}
        ${note.source_label ? `<div class="card-sub" style="margin:0">${esc(note.source_label)}</div>` : ''}
      </header>
      ${showResume ? `
        <div class="reader-resume-banner" id="readerResumeBanner">
          <span>Вы остановились на ${pct}%</span>
          <button class="reader-resume-btn" type="button" data-action="resume-note-pos">Продолжить</button>
        </div>
      ` : ''}
      ${renderNoteBlocksHtml(note)}
    </article>
  `;
}

function emptyStateHtml(title, desc, action, btnLabel) {
  return `
    <div class="empty-state">
      <div class="empty-title">${esc(title)}</div>
      <div class="empty-desc">${esc(desc)}</div>
      ${action && btnLabel ? `<button class="btn-inline btn-inline-primary" type="button" data-action="${esc(action)}">${esc(btnLabel)}</button>` : ''}
    </div>
  `;
}
