/* Главный контроллер KSFS+ Mini App: навигация, рендер, события, прогресс чтения и запуск */

function currentView() {
  return navStack[navStack.length - 1];
}

function saveCurrentScroll() {
  const v = currentView();
  if (v) v.scrollY = window.scrollY || 0;
}

function syncBackButton() {
  if (!tg || !tg.BackButton) return;
  if (openSheetId || navStack.length > 1) tg.BackButton.show();
  else tg.BackButton.hide();
}

function pushView(v) {
  saveCurrentScroll();
  haptic('select');
  navStack.push({ ...v, scrollY: 0 });
  render();
  window.scrollTo({ top: 0 });
}

function goBack() {
  if (openSheetId) {
    closeSheet(openSheetId);
    return;
  }
  if (navStack.length <= 1) return;
  haptic('select');
  navStack.pop();
  const prev = currentView();
  activeNote = prev && prev.type === 'note' ? (NOTES_CACHE[prev.id] || null) : null;
  render();
  requestAnimationFrame(() => window.scrollTo({ top: prev.scrollY || 0 }));
}

function switchTab(tab) {
  haptic('select');
  activeNote = null;
  navStack = [{ type: 'tab', tab, scrollY: 0 }];
  render();
  window.scrollTo({ top: 0 });
}

function togglePreviewTheme() {
  const nextDark = !document.documentElement.classList.contains('dark');
  userState.prefs.theme = nextDark ? 'dark' : 'light';
  setDarkTheme(nextDark, true);
  saveCoreState();
  render();
}

function toggleBookmark(id) {
  haptic('light');
  const idx = userState.bookmarks.indexOf(id);
  if (idx >= 0) {
    userState.bookmarks.splice(idx, 1);
    showToast('Убрано из закладок', {
      onUndo: () => {
        if (!userState.bookmarks.includes(id)) userState.bookmarks.push(id);
        saveCoreState();
        render();
      }
    });
  } else {
    userState.bookmarks.push(id);
    showToast('Сохранено в «Моё»');
  }
  saveCoreState();
  render();
}

function toggleLessonDone(courseId, lessonN) {
  haptic('light');
  const key = `${courseId}:${lessonN}`;
  if (userState.done[key]) delete userState.done[key];
  else {
    userState.done[key] = 1;
    userState.lastCourse = courseId;
  }
  saveCoreState();
  render();
}

async function openNoteView(noteId) {
  const meta = getNoteMeta(noteId);
  if (!meta) {
    showToast('Конспект не найден');
    return;
  }
  activeNoteBannerDismissed = false;
  if (!NOTES_CACHE[noteId]) {
    try {
      const resp = await fetch(meta.url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      NOTES_CACHE[noteId] = await resp.json();
    } catch (_) {
      showToast('Не удалось загрузить конспект');
      return;
    }
  }
  activeNote = NOTES_CACHE[noteId];
  userState.lastNote = noteId;
  saveCoreState();
  pushView({ type: 'note', id: noteId });
}

function jumpToAnchor(anchorId) {
  const target = document.getElementById(`sec-${anchorId}`);
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// Обновление полосы прогресса чтения и автосохранение позиции
let readerScrollRaf = null;
let readerSaveTimer = null;

function handleReaderScroll() {
  if (currentView().type !== 'note' || !activeNote) return;
  if (readerScrollRaf) return;
  readerScrollRaf = requestAnimationFrame(() => {
    readerScrollRaf = null;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const y = Math.max(0, window.scrollY || 0);
    const pct = Math.min(1, y / maxScroll);
    const fill = document.getElementById('readerProgressFill');
    if (fill) fill.style.transform = `scaleX(${pct})`;

    clearTimeout(readerSaveTimer);
    readerSaveTimer = setTimeout(() => {
      if (activeNote && y > 40) {
        saveReadPos(activeNote.id, { pct: Number(pct.toFixed(3)), y: Math.round(y), ts: Date.now() });
      }
    }, 350);
  });
}

function render() {
  if (!DB) return;
  const view = currentView();
  const screen = document.getElementById('screen');
  const backBtn = document.getElementById('backBtn');
  const brandMark = document.getElementById('brandMark');
  const searchTopBtn = document.getElementById('searchTopBtn');
  const tocTopBtn = document.getElementById('tocTopBtn');
  const bookmarkTopBtn = document.getElementById('bookmarkTopBtn');
  const readerTrack = document.getElementById('readerProgressTrack');
  const readerCtaBar = document.getElementById('readerCtaBar');
  const tabbar = document.getElementById('tabbar');
  const titleEl = document.getElementById('headerTitle');
  const subEl = document.getElementById('headerSub');

  const isRoot = navStack.length === 1;
  const noteObj = view.type === 'note' ? (NOTES_CACHE[view.id] || activeNote) : null;
  if (view.type === 'note') activeNote = noteObj;
  const isReader = Boolean(noteObj);
  const isHome = view.type === 'tab' && view.tab === 'home';

  backBtn.classList.toggle('hidden', isRoot);
  brandMark.classList.toggle('hidden', !isRoot);
  // На Главной поиск уже выведен крупным полем — не дублируем иконку в шапке
  searchTopBtn.classList.toggle('hidden', isHome || view.type === 'search' || isReader);
  tocTopBtn.classList.toggle('hidden', !isReader);
  bookmarkTopBtn.classList.toggle('hidden', !isReader);
  readerTrack.classList.toggle('hidden', !isReader);
  readerCtaBar.classList.toggle('hidden', !isReader);
  tabbar.classList.toggle('hidden', isReader);
  screen.classList.toggle('screen-reader', isReader);
  syncBackButton();

  if (isReader) {
    const starred = userState.bookmarks.includes(`note:${activeNote.id}`);
    bookmarkTopBtn.setAttribute('aria-pressed', String(starred));
    bookmarkTopBtn.innerHTML = ICON.bookmark(starred);
    titleEl.textContent = activeNote.title;
    subEl.textContent = `${activeNote.kind_label} · ~${activeNote.read_minutes}\u00a0мин`;
    screen.innerHTML = renderNoteReader(activeNote);

    const relCourse = getCourse(activeNote.course_id);
    const ctaLabel = document.getElementById('readerCtaLabel');
    ctaLabel.textContent = relCourse && relCourse.published
      ? `К аудиоуроку · Урок ${activeNote.lesson_n || 1}`
      : 'Открыть связанный курс';
    requestAnimationFrame(handleReaderScroll);
  } else if (view.type === 'tab') {
    const headers = {
      home: ['KSFS+', 'Библиотека знаний'],
      catalog: ['Каталог', `${DB.courses.length}\u00a0${pluralRu(DB.courses.length, 'курс', 'курса', 'курсов')} · ${DB.lecturers.length}\u00a0${pluralRu(DB.lecturers.length, 'лектор', 'лектора', 'лекторов')}`],
      read: ['Чтение', `${NOTES_INDEX.length}\u00a0${pluralRu(NOTES_INDEX.length, 'конспект', 'конспекта', 'конспектов')} · ${DB.books.length}\u00a0PDF`],
      my: ['Моё обучение', 'Прогресс, заметки и закладки']
    };
    titleEl.textContent = headers[view.tab][0];
    subEl.textContent = headers[view.tab][1];
    if (view.tab === 'home') screen.innerHTML = renderHome();
    if (view.tab === 'catalog') screen.innerHTML = renderCatalog();
    if (view.tab === 'read') screen.innerHTML = renderRead();
    if (view.tab === 'my') screen.innerHTML = renderMy();
  } else if (view.type === 'search') {
    titleEl.textContent = 'Поиск';
    subEl.textContent = 'Курсы, конспекты, книги и речь';
    screen.innerHTML = renderSearch();
  } else if (view.type === 'resources') {
    titleEl.textContent = 'Каналы и сайты';
    subEl.textContent = 'Проверенные источники';
    screen.innerHTML = renderResources();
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
    const on = btn.dataset.tab === activeTab;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-current', on ? 'page' : 'false');
  });
  document.getElementById('myDot').classList.toggle('hidden', userState.bookmarks.length === 0 && getAllSavedNotes().length === 0);
}

// Делегированный обработчик кликов (один слушатель вместо сотен inline onclick)
function handleActionClick(e) {
  const target = e.target.closest('[data-action]');
  if (!target) return;
  const act = target.dataset.action;

  switch (act) {
    case 'switch-tab':
      switchTab(target.dataset.tab);
      break;
    case 'switch-tab-catalog':
      switchTab('catalog');
      break;
    case 'open-search':
      pushView({ type: 'search' });
      setTimeout(() => document.getElementById('searchInput')?.focus(), 50);
      break;
    case 'open-course':
      userState.lastCourse = target.dataset.courseId;
      saveCoreState();
      pushView({ type: 'course', id: target.dataset.courseId });
      break;
    case 'open-course-c0004':
      userState.lastCourse = 'C0004';
      saveCoreState();
      pushView({ type: 'course', id: 'C0004' });
      break;
    case 'open-lecturer':
      pushView({ type: 'lecturer', id: target.dataset.lecturerId });
      break;
    case 'open-subject':
      ui.catalogMode = 'subjects';
      ui.selectedSubject = target.dataset.subjectId;
      ui.catalogScope = 'all';
      ui.catalogLimit = PAGE_SIZE;
      switchTab('catalog');
      break;
    case 'open-read-notes':
      ui.readTab = 'notes';
      switchTab('read');
      break;
    case 'open-resources':
      pushView({ type: 'resources' });
      break;
    case 'open-note':
      openNoteView(target.dataset.noteId);
      break;
    case 'open-lesson':
      openLessonSheet(target.dataset.courseId, Number(target.dataset.lessonN), target.dataset.ts || null, target);
      break;
    case 'open-filter-sheet':
      openFilterSheet(target);
      break;
    case 'toggle-bookmark':
      toggleBookmark(target.dataset.bmId);
      break;
    case 'toggle-lesson-done':
      toggleLessonDone(target.dataset.courseId, Number(target.dataset.lessonN));
      break;
    case 'edit-note':
      openNoteEditor(target.dataset.courseId, target.dataset.lessonKey || '_c', target);
      break;
    case 'open-ext':
      e.preventDefault();
      openTgLink(target.dataset.url);
      break;
    case 'open-fn':
      openFootnoteSheet(target.dataset.fnId, target);
      break;
    case 'jump-anchor':
      e.preventDefault();
      jumpToAnchor(target.dataset.anchor);
      break;
    case 'jump-toc':
      closeSheet('tocSheet', { restoreFocus: false });
      setTimeout(() => jumpToAnchor(target.dataset.anchor), 60);
      break;
    case 'resume-note-pos':
      if (activeNote && userState.readPos[activeNote.id]) {
        activeNoteBannerDismissed = true;
        const y = userState.readPos[activeNote.id].y || 0;
        document.getElementById('readerResumeBanner')?.remove();
        window.scrollTo({ top: y, behavior: 'smooth' });
      }
      break;
    case 'set-catalog-mode':
      ui.catalogMode = target.dataset.mode;
      haptic('select');
      render();
      break;
    case 'reset-catalog-filters':
      ui.catalogScope = 'all';
      ui.selectedSubject = null;
      ui.catalogLimit = PAGE_SIZE;
      render();
      break;
    case 'more-catalog':
      ui.catalogLimit += PAGE_SIZE;
      render();
      break;
    case 'more-az':
      ui.azLimit += PAGE_SIZE;
      document.getElementById('azListBox').innerHTML = renderAzGroupsHtml();
      break;
    case 'clear-az':
      ui.azFilterText = '';
      ui.azLimit = PAGE_SIZE;
      render();
      break;
    case 'set-read-tab':
      ui.readTab = target.dataset.tab || 'books';
      haptic('select');
      render();
      break;
    case 'select-book-sec':
      ui.selectedBookSection = target.dataset.sec;
      ui.booksLimit = PAGE_SIZE;
      haptic('select');
      render();
      break;
    case 'more-books':
      ui.booksLimit += PAGE_SIZE;
      document.getElementById('booksListBox').innerHTML = renderBooksListHtml();
      break;
    case 'clear-books':
      ui.bookFilterText = '';
      ui.selectedBookSection = 'Все';
      ui.booksLimit = PAGE_SIZE;
      render();
      break;
    case 'set-res-tab':
      ui.resTab = target.dataset.tab;
      ui.resGroup = 'Все';
      haptic('select');
      render();
      break;
    case 'set-res-group':
      ui.resGroup = target.dataset.group;
      haptic('select');
      render();
      break;
    case 'clear-res':
      ui.resQuery = '';
      ui.resGroup = 'Все';
      render();
      break;
    case 'set-search-hint':
      ui.searchQuery = target.dataset.query;
      render();
      break;
    case 'set-search-scope':
      ui.searchScope = target.dataset.scope;
      haptic('select');
      render();
      break;
    case 'clear-search':
      ui.searchQuery = '';
      render();
      document.getElementById('searchInput')?.focus();
      break;
    case 'set-font-size':
      applyReaderFontSize(target.dataset.fontSize, true);
      haptic('select');
      render();
      break;
    case 'reload-page':
      location.reload();
      break;
    case 'toggle-preview-theme':
      togglePreviewTheme();
      break;
    case 'add-home-shortcut':
      try { if (tg && typeof tg.addToHomeScreen === 'function') tg.addToHomeScreen(); } catch (_) {}
      break;
  }
}

function handleLiveInput(e) {
  const id = e.target.id;
  if (id === 'searchInput') {
    ui.searchQuery = e.target.value;
    const box = document.getElementById('searchResultsBox');
    if (box) box.innerHTML = renderSearchResultsHtml();
  } else if (id === 'azFilterInput') {
    ui.azFilterText = e.target.value;
    ui.azLimit = PAGE_SIZE;
    const box = document.getElementById('azListBox');
    if (box) box.innerHTML = renderAzGroupsHtml();
  } else if (id === 'bookFilterInput') {
    ui.bookFilterText = e.target.value;
    ui.booksLimit = PAGE_SIZE;
    const box = document.getElementById('booksListBox');
    if (box) box.innerHTML = renderBooksListHtml();
  } else if (id === 'resFilterInput') {
    ui.resQuery = e.target.value;
    const box = document.getElementById('resListBox');
    if (box) box.innerHTML = renderResourcesListHtml();
  }
}

async function boot() {
  initTelegramBridge(goBack);
  initSheets();

  document.getElementById('backBtn').addEventListener('click', goBack);
  document.getElementById('searchTopBtn').addEventListener('click', () => {
    pushView({ type: 'search' });
    setTimeout(() => document.getElementById('searchInput')?.focus(), 50);
  });
  document.getElementById('tocTopBtn').addEventListener('click', (e) => openTocSheet(e.currentTarget));
  document.getElementById('bookmarkTopBtn').addEventListener('click', () => {
    if (activeNote) toggleBookmark(`note:${activeNote.id}`);
  });
  document.getElementById('readerCtaBtn').addEventListener('click', (e) => {
    if (!activeNote) return;
    const rel = getCourse(activeNote.course_id);
    if (rel && rel.published && (rel.lessons || []).length) {
      openLessonSheet(rel.id, activeNote.lesson_n || 1, null, e.currentTarget);
    } else if (rel) {
      pushView({ type: 'course', id: rel.id });
    }
  });
  document.querySelectorAll('.tab-item').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.getElementById('toastUndoBtn').addEventListener('click', () => {
    const fn = toastUndoFn;
    toastUndoFn = null;
    clearTimeout(toastTimer);
    document.getElementById('toast').classList.add('hidden');
    if (fn) fn();
  });

  document.getElementById('screen').addEventListener('click', handleActionClick);
  document.getElementById('screen').addEventListener('input', handleLiveInput);
  document.getElementById('tocList').addEventListener('click', handleActionClick);
  document.getElementById('fnSheetBody').addEventListener('click', handleActionClick);
  window.addEventListener('scroll', handleReaderScroll, { passive: true });

  try {
    const [catResp, trResp, notesResp] = await Promise.all([
      fetch('data/miniapp-catalog.json'),
      fetch('data/miniapp-transcripts.json').catch(() => null),
      fetch('data/miniapp-notes.json').catch(() => null)
    ]);
    if (!catResp.ok) throw new Error(`HTTP ${catResp.status}`);
    DB = await catResp.json();
    if (Array.isArray(DB.books_canon)) {
      DB.books_canon.forEach((b) => {
        const grp = [b.title, ...(b.aliases || [])].map((x) => normText(x).trim()).filter(Boolean);
        if (grp.length > 1) SYNONYMS.push(grp);
      });
    }
    if (trResp && trResp.ok) TRANSCRIPTS = await trResp.json();
    if (notesResp && notesResp.ok) {
      const notesJson = await notesResp.json();
      NOTES_INDEX = notesJson.notes || [];
    }

    await loadUserState();
    applyReaderFontSize(userState.prefs.fontSize || 17, false);
    if (!isInTelegram && userState.prefs.theme) {
      setDarkTheme(userState.prefs.theme === 'dark', false);
    }

    // Глубокие ссылки из бота или URL (?course=C0004, ?note=sharh-matn-1)
    const params = new URLSearchParams(location.search);
    const startParam = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || params.get('course');
    const noteParam = params.get('note');
    render();
    if (noteParam && getNoteMeta(noteParam)) {
      await openNoteView(noteParam);
    } else if (startParam && getCourse(startParam)) {
      pushView({ type: 'course', id: startParam });
    }
  } catch (err) {
    document.getElementById('screen').innerHTML = `
      <div class="empty-state">
        <div class="empty-title">Не удалось загрузить каталог</div>
        <div class="empty-desc">Проверьте интернет-соединение и попробуйте ещё раз.</div>
        <button class="btn-inline btn-inline-primary" type="button" data-action="reload-page">Обновить</button>
      </div>
    `;
  }
}

boot();
