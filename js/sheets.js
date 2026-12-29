/* Нижние шторки KSFS+: доступность, свайп вниз (Track→Release), фокус-ловушка и возврат фокуса */

let openSheetId = null;
let lastTriggerEl = null;
let activeSheetLesson = null;
let activeNoteEdit = null;
let draftFilterScope = 'all';
let draftFilterSubject = null;

function openSheet(id, triggerEl = null, opts = {}) {
  const el = document.getElementById(id);
  if (!el) return;
  const preserveTrigger = Boolean(opts.preserveTrigger);
  if (openSheetId && openSheetId !== id) closeSheet(openSheetId, { restoreFocus: false, force: true });
  if (!preserveTrigger) lastTriggerEl = triggerEl || document.activeElement;
  openSheetId = id;
  el.removeAttribute('inert');
  el.classList.add('open');
  const appShell = document.getElementById('app');
  if (appShell) appShell.setAttribute('inert', '');
  if (tg && tg.BackButton) tg.BackButton.show();
  setTimeout(() => {
    const first = el.querySelector('textarea, input, button:not(.sheet-close-btn), .sheet-close-btn');
    if (first) first.focus({ preventScroll: true });
  }, 40);
}

function closeSheet(id = openSheetId, opts = { restoreFocus: true }) {
  if (!id) return;
  const el = document.getElementById(id);
  if (!el) return;
  const card = el.querySelector('.sheet-card');
  if (card) card.style.transform = '';
  // Защита от случайной потери несохранённой заметки (без нативного window.confirm)
  if (id === 'noteEditSheet' && !opts.force && isNoteDirty()) {
    const warn = document.getElementById('noteDirtyConfirm');
    if (warn) {
      warn.classList.remove('hidden');
      document.getElementById('noteStayBtn')?.focus({ preventScroll: true });
    }
    return;
  }
  const warn = document.getElementById('noteDirtyConfirm');
  if (warn) warn.classList.add('hidden');
  el.classList.remove('open');
  el.setAttribute('inert', '');
  openSheetId = null;
  const appShell = document.getElementById('app');
  if (appShell) appShell.removeAttribute('inert');
  if (typeof syncBackButton === 'function') syncBackButton();
  if (opts.restoreFocus) {
    const fallback = document.getElementById('screen');
    const target = (lastTriggerEl && lastTriggerEl.isConnected && typeof lastTriggerEl.focus === 'function')
      ? lastTriggerEl
      : fallback;
    if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
  }
  if (!opts.keepTrigger) lastTriggerEl = null;
}

function openLessonSheet(courseId, lessonN, highlightTs = null, triggerEl = null) {
  const c = getCourse(courseId);
  if (!c) return;
  const l = (c.lessons || []).find((x) => x.n === lessonN) || (c.lessons || [])[0];
  if (!l) return;
  activeSheetLesson = { courseId, lessonN: l.n, url: l.url || c.card_url || c.source_url };
  userState.lastCourse = courseId;
  saveCoreState();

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

  const done = Boolean(userState.done[`${courseId}:${l.n}`]);
  document.getElementById('sheetToggleDoneBtn').textContent = done ? 'Снять отметку' : 'Пройден';
  const hasNote = Boolean(getNoteText(courseId, String(l.n)));
  document.getElementById('sheetNoteBtn').textContent = hasNote ? 'Моя заметка' : 'Заметка';
  haptic('light');
  openSheet('lessonSheet', triggerEl);
}

function openFilterSheet(triggerEl = null) {
  draftFilterScope = ui.catalogScope;
  draftFilterSubject = ui.selectedSubject;
  renderFilterSheetBody();
  openSheet('filterSheet', triggerEl);
}

function renderFilterSheetBody() {
  const pubCnt = DB.courses.filter((c) => c.published).length;
  const cleanCnt = DB.courses.filter((c) => c.cleaned).length;
  const scopeBox = document.getElementById('filterScopeList');
  scopeBox.innerHTML = [
    ['all', `Все (${DB.courses.length})`],
    ['published', `В KSFS+ (${pubCnt})`],
    ['cleaned', `Чистый звук (${cleanCnt})`]
  ].map(([val, lbl]) => `
    <button class="pill ${draftFilterScope === val ? 'active' : ''}" type="button" data-draft-scope="${val}">${lbl}</button>
  `).join('');

  const scoped = draftFilterScope === 'published'
    ? DB.courses.filter((c) => c.published)
    : draftFilterScope === 'cleaned'
      ? DB.courses.filter((c) => c.cleaned)
      : DB.courses;
  const looseCnt = scoped.filter((c) => !c.subject).length;
  const subjBox = document.getElementById('filterSubjectList');
  subjBox.innerHTML = [
    `<button class="pill ${!draftFilterSubject ? 'active' : ''}" type="button" data-draft-subj="">Все разделы</button>`,
    ...DB.subjects.map((s) => {
      const cnt = scoped.filter((c) => c.subject === s.id).length;
      if (!cnt) return '';
      return `<button class="pill ${draftFilterSubject === s.id ? 'active' : ''}" type="button" data-draft-subj="${esc(s.id)}">${esc(SUBJECT_SHORT[s.id] || s.name)} (${cnt})</button>`;
    }),
    looseCnt ? `<button class="pill ${draftFilterSubject === '_none' ? 'active' : ''}" type="button" data-draft-subj="_none">Общие (${looseCnt})</button>` : ''
  ].join('');

  const totalMatch = draftFilterSubject === '_none'
    ? scoped.filter((c) => !c.subject).length
    : draftFilterSubject
      ? scoped.filter((c) => c.subject === draftFilterSubject).length
      : scoped.length;
  document.getElementById('filterSheetSub').textContent = `Подходит курсов: ${totalMatch}`;
  document.getElementById('filterApplyBtn').textContent = `Показать (${totalMatch})`;
}

function openTocSheet(triggerEl = null) {
  if (!activeNote) return;
  document.getElementById('tocSheetSub').textContent = activeNote.title;
  const list = document.getElementById('tocList');
  list.innerHTML = (activeNote.toc || []).map((t) => `
    <button class="toc-item ${t.level === 3 ? 'toc-item-sub' : ''}" type="button" data-action="jump-toc" data-anchor="${esc(t.id)}">${esc(t.title)}</button>
  `).join('');

  document.querySelectorAll('#readerFontSeg .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.fontSize) === userState.prefs.fontSize);
  });
  const themeBtn = document.getElementById('tocThemeBtn');
  if (!isInTelegram) {
    themeBtn.classList.remove('hidden');
    themeBtn.textContent = document.documentElement.classList.contains('dark') ? 'Светлая тема' : 'Тёмная тема';
  } else {
    themeBtn.classList.add('hidden');
  }
  openSheet('tocSheet', triggerEl);
}

function openFootnoteSheet(fnId, triggerEl = null) {
  if (!activeNote) return;
  const fn = (activeNote.footnotes || []).find((x) => x.id === fnId);
  if (!fn) return;
  document.getElementById('fnSheetTitle').textContent = `Примечание ${fn.n}`;
  document.getElementById('fnSheetBody').innerHTML = renderInlineMd(fn.text, {});
  openSheet('footnoteSheet', triggerEl);
}

function openNoteEditor(courseId, lessonKey = '_c', triggerEl = null, opts = {}) {
  const c = getCourse(courseId);
  const existing = getNoteText(courseId, lessonKey);
  activeNoteEdit = { courseId, lessonKey, initial: existing };
  document.getElementById('noteEditKicker').textContent = lessonKey === '_c' ? 'Заметка к курсу' : `Заметка к уроку ${lessonKey}`;
  document.getElementById('noteEditTitle').textContent = c ? c.title : courseId;
  const ta = document.getElementById('noteTextarea');
  ta.value = existing;
  document.getElementById('noteDeleteBtn').classList.toggle('hidden', !existing);
  document.getElementById('noteError').classList.add('hidden');
  document.getElementById('noteDirtyConfirm')?.classList.add('hidden');
  updateNoteByteCounter();
  openSheet('noteEditSheet', triggerEl, opts);
}

function isNoteDirty() {
  if (!activeNoteEdit) return false;
  const ta = document.getElementById('noteTextarea');
  return ta.value.trim() !== String(activeNoteEdit.initial || '').trim();
}

function updateNoteByteCounter() {
  if (!activeNoteEdit) return;
  const ta = document.getElementById('noteTextarea');
  const nextMap = { ...getCourseNoteMap(activeNoteEdit.courseId) };
  if (ta.value.trim()) nextMap[activeNoteEdit.lessonKey] = ta.value.trim();
  else delete nextMap[activeNoteEdit.lessonKey];
  const used = Object.keys(nextMap).length ? utf8Bytes(JSON.stringify(nextMap)) : 0;
  const cntEl = document.getElementById('noteByteCounter');
  cntEl.textContent = `${used.toLocaleString('ru-RU')} / ${NOTE_MAX_BYTES.toLocaleString('ru-RU')} Б`;
  cntEl.classList.toggle('over', used > NOTE_MAX_BYTES);
}

// Свайп вниз по шторке (Track: прямой transform, Release: порог 30% или скорость)
function bindSheetSwipe(backdrop) {
  const card = backdrop.querySelector('.sheet-card');
  if (!card) return;
  let startY = 0;
  let curY = 0;
  let startTime = 0;
  let dragging = false;

  card.addEventListener('pointerdown', (e) => {
    if (card.scrollTop > 2) return;
    if (e.target.closest('button, a, input, textarea, select')) return;
    startY = e.clientY;
    curY = startY;
    startTime = Date.now();
    dragging = true;
    card.style.transition = 'none';
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dy = e.clientY - startY;
    if (dy <= 0) return;
    curY = e.clientY;
    card.style.transform = `translateY(${dy}px)`;
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    card.style.transition = '';
    const dy = curY - startY;
    const dt = Math.max(1, Date.now() - startTime);
    const vel = dy / dt;
    if (dy > card.offsetHeight * 0.28 || (dy > 60 && vel > 0.45)) {
      closeSheet(backdrop.id);
    } else {
      card.style.transform = '';
    }
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
}

function initSheets() {
  document.querySelectorAll('.sheet-backdrop').forEach((bd) => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) closeSheet(bd.id);
    });
    bindSheetSwipe(bd);
  });

  document.querySelectorAll('[data-close-sheet]').forEach((btn) => {
    btn.addEventListener('click', () => closeSheet(btn.dataset.closeSheet));
  });

  // Кнопки шторки урока
  document.getElementById('sheetOpenGroupBtn').addEventListener('click', () => {
    if (activeSheetLesson && activeSheetLesson.url) openTgLink(activeSheetLesson.url);
    closeSheet('lessonSheet');
  });
  document.getElementById('sheetToggleDoneBtn').addEventListener('click', () => {
    if (!activeSheetLesson) return;
    toggleLessonDone(activeSheetLesson.courseId, activeSheetLesson.lessonN);
    closeSheet('lessonSheet');
  });
  document.getElementById('sheetNoteBtn').addEventListener('click', () => {
    if (!activeSheetLesson) return;
    const { courseId, lessonN } = activeSheetLesson;
    closeSheet('lessonSheet', { restoreFocus: false, keepTrigger: true, force: true });
    openNoteEditor(courseId, String(lessonN), null, { preserveTrigger: true });
  });

  // Кнопки шторки фильтров
  document.getElementById('filterScopeList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-draft-scope]');
    if (!btn) return;
    draftFilterScope = btn.dataset.draftScope;
    haptic('select');
    renderFilterSheetBody();
  });
  document.getElementById('filterSubjectList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-draft-subj]');
    if (!btn) return;
    draftFilterSubject = btn.dataset.draftSubj || null;
    haptic('select');
    renderFilterSheetBody();
  });
  document.getElementById('filterResetBtn').addEventListener('click', () => {
    draftFilterScope = 'all';
    draftFilterSubject = null;
    renderFilterSheetBody();
  });
  document.getElementById('filterApplyBtn').addEventListener('click', () => {
    ui.catalogScope = draftFilterScope;
    ui.selectedSubject = draftFilterSubject;
    ui.catalogLimit = PAGE_SIZE;
    closeSheet('filterSheet');
    render();
  });

  // Кнопки шторки оглавления читалки
  document.getElementById('readerFontSeg').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-font-size]');
    if (!btn) return;
    applyReaderFontSize(btn.dataset.fontSize);
    document.querySelectorAll('#readerFontSeg .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    haptic('select');
  });
  document.getElementById('tocTopJumpBtn').addEventListener('click', () => {
    closeSheet('tocSheet');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.getElementById('tocThemeBtn').addEventListener('click', () => {
    togglePreviewTheme();
    document.getElementById('tocThemeBtn').textContent = document.documentElement.classList.contains('dark') ? 'Светлая тема' : 'Тёмная тема';
  });

  // Кнопки шторки личной заметки
  document.getElementById('noteTextarea').addEventListener('input', () => {
    updateNoteByteCounter();
    document.getElementById('noteError').classList.add('hidden');
    document.getElementById('noteDirtyConfirm')?.classList.add('hidden');
  });
  document.getElementById('noteStayBtn')?.addEventListener('click', () => {
    document.getElementById('noteDirtyConfirm')?.classList.add('hidden');
    document.getElementById('noteTextarea')?.focus({ preventScroll: true });
  });
  document.getElementById('noteDiscardBtn')?.addEventListener('click', () => {
    if (activeNoteEdit) activeNoteEdit.initial = document.getElementById('noteTextarea').value.trim();
    closeSheet('noteEditSheet', { force: true });
  });
  document.getElementById('noteSaveBtn').addEventListener('click', () => {
    if (!activeNoteEdit) return;
    const text = document.getElementById('noteTextarea').value;
    const res = saveCourseLessonNote(activeNoteEdit.courseId, activeNoteEdit.lessonKey, text);
    if (!res.ok) {
      const errEl = document.getElementById('noteError');
      errEl.textContent = res.error;
      errEl.classList.remove('hidden');
      return;
    }
    haptic('success');
    activeNoteEdit.initial = text.trim();
    closeSheet('noteEditSheet', { force: true });
    showToast(text.trim() ? 'Заметка сохранена' : 'Заметка удалена');
    render();
  });
  document.getElementById('noteDeleteBtn').addEventListener('click', () => {
    if (!activeNoteEdit) return;
    const { courseId, lessonKey } = activeNoteEdit;
    const prev = getNoteText(courseId, lessonKey);
    saveCourseLessonNote(courseId, lessonKey, '');
    activeNoteEdit.initial = '';
    closeSheet('noteEditSheet', { force: true });
    showToast('Заметка удалена', {
      onUndo: () => {
        saveCourseLessonNote(courseId, lessonKey, prev);
        render();
      }
    });
    render();
  });

  // Клавиатура: Esc закрывает шторку, Tab держит фокус внутри открытой шторки
  document.addEventListener('keydown', (e) => {
    if (!openSheetId) {
      if (e.key === 'Escape' && navStack.length > 1) goBack();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      closeSheet(openSheetId);
      return;
    }
    if (e.key === 'Tab') {
      const modal = document.getElementById(openSheetId);
      const focusable = [...modal.querySelectorAll('button:not([disabled]), a[href], input, textarea, select')].filter((n) => n.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!modal.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
        return;
      }
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
}
