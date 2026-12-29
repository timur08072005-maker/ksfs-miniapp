/* KSFS+ Mini App: состояние, хранилище (Telegram CloudStorage + localStorage), Telegram Bot API 8.0+ и хелперы */

const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
const isInTelegram = Boolean(tg && tg.initData && tg.initData.length > 0);

const NOTE_MAX_BYTES = 3600; // Безопасный потолок внутри лимита Telegram CloudStorage (4096 Б на ключ)
const PAGE_SIZE = 25;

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

// Пошаговый старт «С чего начать» на Главной
const START_STEPS = [
  { courseId: 'C0004', noteId: 'sharh-matn-1', label: 'Шаг 1 · Основа шахады', hint: '12\u00a0уроков + матн и шарх' },
  { courseId: 'C0005', noteId: null, label: 'Шаг 2 · Три основы', hint: 'Познание Господа, религии и Пророка\u00a0ﷺ' },
  { courseId: 'C0242', noteId: null, label: 'Шаг 3 · Основы Сунны', hint: '4\u00a0урока с чистым звуком' }
];

// Единый набор векторных иконок (стиль Lucide, currentColor)
const ICON = {
  chevron: '<svg class="chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>',
  play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
  check: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>',
  bookmark: (on) => `<svg width="19" height="19" viewBox="0 0 24 24" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12a1 1 0 011 1v16l-7-4-7 4V5a1 1 0 011-1z"/></svg>`,
  shield: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 4v5c0 4.5-3 8-7 9-4-1-7-4.5-7-9V7l7-4z"/></svg>',
  ext: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M10 14L20 4M18 13v5a2 2 0 01-2 2H6a2 2 0 01-2-2V8a2 2 0 012-2h5"/></svg>',
  doc: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h7l5 5v13a1 1 0 01-1 1H7a1 1 0 01-1-1V4a1 1 0 011-1z"/><path d="M14 3v5h5"/></svg>',
  search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  filter: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
  note: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/></svg>',
  bookOpen: '<svg class="tile-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 5.5A2.5 2.5 0 014.5 3H12v18H4.5A2.5 2.5 0 002 23.5v-18z" transform="translate(0 -1.5)"/><path d="M22 5.5A2.5 2.5 0 0019.5 3H12v18h7.5a2.5 2.5 0 012.5 2.5v-18z" transform="translate(0 -1.5)"/></svg>',
  compass: '<svg class="tile-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M16 8l-2 6-6 2 2-6z"/></svg>',
  sunMoon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 009 9 9 9 0 11-9-9z"/></svg>'
};

// Глобальное состояние приложения
let DB = null;
let TRANSCRIPTS = { files: 0, chunks: [] };
let NOTES_INDEX = [];
const NOTES_CACHE = {}; // noteId -> full JSON

let userState = {
  done: {},           // { "C0004:1": 1 }
  bookmarks: [],      // ["C0004", "B001", "note:sharh-matn-1"]
  lastCourse: null,
  lastNote: null,
  prefs: { fontSize: 17, theme: null },
  readPos: {},        // { noteId: { pct: 0.42, y: 1240, ts: ... } }
  notes: {},          // { courseId: { _c?: "...", "1": "..." } }
  updatedAt: 0
};

let navStack = [{ type: 'tab', tab: 'home', scrollY: 0 }];
let ui = {
  catalogMode: 'subjects',  // subjects | lecturers | booksAZ
  catalogScope: 'all',      // all | published | cleaned
  selectedSubject: null,
  catalogLimit: PAGE_SIZE,
  azFilterText: '',
  azLimit: PAGE_SIZE,
  readTab: 'notes',         // notes | books
  selectedBookSection: 'Все',
  bookFilterText: '',
  booksLimit: PAGE_SIZE,
  resTab: 'channels',       // channels | sites
  resGroup: 'Все',
  resQuery: '',
  searchQuery: '',
  searchScope: 'all'        // all | courses | speech | notes | books
};

let activeNote = null;
let activeNoteBannerDismissed = false;
let toastTimer = null;
let toastUndoFn = null;

// Безопасные хелперы
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function safeUrl(raw) {
  const u = String(raw || '').trim();
  if (/^https?:\/\//i.test(u)) return u;
  if (/^#[a-z0-9а-яё_-]+$/i.test(u)) return u;
  return '';
}

function utf8Bytes(str) {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(String(str)).length;
  return unescape(encodeURIComponent(String(str))).length;
}

function formatEdition(ed) {
  if (!ed) return '';
  return String(ed).replace(/\s+(\d+)$/, '\u00a0$1');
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

function haptic(kind = 'select') {
  try {
    if (!tg || !tg.HapticFeedback) return;
    if (kind === 'select') tg.HapticFeedback.selectionChanged();
    else if (kind === 'success' || kind === 'warning' || kind === 'error') tg.HapticFeedback.notificationOccurred(kind);
    else tg.HapticFeedback.impactOccurred(kind);
  } catch (_) {}
}

function openTgLink(rawUrl) {
  const url = safeUrl(rawUrl);
  if (!url || url.startsWith('#')) return;
  haptic('light');
  if (tg && typeof tg.openTelegramLink === 'function' && url.startsWith('https://t.me/')) {
    tg.openTelegramLink(url);
  } else if (tg && typeof tg.openLink === 'function' && !url.startsWith('https://t.me/')) {
    tg.openLink(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

function showToast(msg, opts = {}) {
  const el = document.getElementById('toast');
  const txt = document.getElementById('toastText');
  const undoBtn = document.getElementById('toastUndoBtn');
  if (!el || !txt || !undoBtn) return;

  txt.textContent = msg;
  if (typeof opts.onUndo === 'function') {
    toastUndoFn = opts.onUndo;
    undoBtn.textContent = opts.undoLabel || 'Отменить';
    undoBtn.classList.remove('hidden');
  } else {
    toastUndoFn = null;
    undoBtn.classList.add('hidden');
  }
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('hidden');
    toastUndoFn = null;
  }, opts.duration || (opts.onUndo ? 6000 : 2500));
}

// Хранилище: CloudStorage Telegram с безопасным локальным кэшем
const LS_KEY = 'ksfs_state_v2';

function cloudGetItems(keys) {
  return new Promise((resolve) => {
    if (!isInTelegram || !tg.CloudStorage || typeof tg.CloudStorage.getItems !== 'function') {
      return resolve(null);
    }
    try {
      tg.CloudStorage.getItems(keys, (err, vals) => resolve(err ? null : (vals || {})));
    } catch (_) {
      resolve(null);
    }
  });
}

let _cloudWarnShown = false;

function cloudSetItem(key, val) {
  if (!isInTelegram || !tg.CloudStorage || typeof tg.CloudStorage.setItem !== 'function') {
    return Promise.resolve(true);
  }
  const s = String(val);
  if (utf8Bytes(s) > 4096) {
    if (!_cloudWarnShown) {
      _cloudWarnShown = true;
      showToast('Не удалось сохранить в облако: превышен лимит ключа');
    }
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    try {
      tg.CloudStorage.setItem(key, s, (err, ok) => {
        if (err || ok === false) {
          if (!_cloudWarnShown) {
            _cloudWarnShown = true;
            showToast('Нет связи с облаком Telegram — данные сохранены локально');
          }
          resolve(false);
        } else {
          resolve(true);
        }
      });
    } catch (_) {
      resolve(false);
    }
  });
}

function cloudRemoveItem(key) {
  if (!isInTelegram || !tg.CloudStorage || typeof tg.CloudStorage.removeItem !== 'function') return Promise.resolve(true);
  return new Promise((resolve) => {
    try {
      tg.CloudStorage.removeItem(key, (err) => resolve(!err));
    } catch (_) {
      resolve(false);
    }
  });
}

function shardJsonChunks(objOrArr, maxBytes = NOTE_MAX_BYTES) {
  const isArr = Array.isArray(objOrArr);
  const chunks = [];
  let cur = isArr ? [] : {};
  const entries = isArr ? objOrArr.map((v, i) => [i, v]) : Object.entries(objOrArr);
  entries.forEach(([k, v]) => {
    const test = isArr ? [...cur, v] : { ...cur, [k]: v };
    if (utf8Bytes(JSON.stringify(test)) > maxBytes && (isArr ? cur.length : Object.keys(cur).length)) {
      chunks.push(JSON.stringify(cur));
      cur = isArr ? [v] : { [k]: v };
    } else {
      cur = test;
    }
  });
  if (isArr ? cur.length : Object.keys(cur).length) chunks.push(JSON.stringify(cur));
  return chunks.length ? chunks : [isArr ? '[]' : '{}'];
}

async function saveShardedCloud(prefix, data) {
  const chunks = shardJsonChunks(data);
  const existingKeys = await cloudGetKeys();
  const oldShards = existingKeys.filter((k) => k === prefix || k.startsWith(`${prefix}_`));
  const tasks = [];
  chunks.forEach((chunk, idx) => tasks.push(cloudSetItem(`${prefix}_${idx}`, chunk)));
  const keep = new Set(chunks.map((_, idx) => `${prefix}_${idx}`));
  oldShards.forEach((k) => {
    if (!keep.has(k)) tasks.push(cloudRemoveItem(k));
  });
  await Promise.all(tasks);
}

function loadShardedValue(prefix, vals, fallbackIsArr) {
  const shardKeys = Object.keys(vals)
    .filter((k) => k.startsWith(`${prefix}_`) && /^\d+$/.test(k.slice(prefix.length + 1)))
    .sort((a, b) => Number(a.slice(prefix.length + 1)) - Number(b.slice(prefix.length + 1)));
  if (shardKeys.length) {
    if (fallbackIsArr) {
      const merged = [];
      shardKeys.forEach((k) => {
        if (vals[k]) merged.push(...JSON.parse(vals[k]));
      });
      return [...new Set(merged)];
    }
    const merged = {};
    shardKeys.forEach((k) => {
      if (vals[k]) Object.assign(merged, JSON.parse(vals[k]));
    });
    return merged;
  }
  if (vals[prefix]) return JSON.parse(vals[prefix]);
  return fallbackIsArr ? [] : {};
}

function cloudGetKeys() {
  return new Promise((resolve) => {
    if (!isInTelegram || !tg.CloudStorage || typeof tg.CloudStorage.getKeys !== 'function') {
      return resolve([]);
    }
    try {
      tg.CloudStorage.getKeys((err, keys) => resolve(err ? [] : (keys || [])));
    } catch (_) {
      resolve([]);
    }
  });
}

function readLocalState() {
  try {
    const rawV2 = localStorage.getItem(LS_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      userState = { ...userState, ...parsed, prefs: { fontSize: 17, theme: null, ...(parsed.prefs || {}) } };
      return;
    }
    // Мягкая миграция из старого формата ksfs_state_v1
    const rawV1 = localStorage.getItem('ksfs_state_v1');
    if (rawV1) {
      const old = JSON.parse(rawV1);
      userState.done = old.done || {};
      userState.bookmarks = old.bookmarks || [];
      userState.lastCourse = old.lastCourse || null;
    }
  } catch (_) {}
}

function writeLocalState() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(userState));
  } catch (_) {}
}

async function loadUserState() {
  readLocalState();
  const baseKeys = ['ksfs_done', 'ksfs_bm', 'ksfs_last', 'ksfs_last_note', 'ksfs_prefs', 'ksfs_updated'];
  const allKeys = await cloudGetKeys();
  const extraKeys = allKeys.filter((k) => (
    k.startsWith('ksfs_note_') ||
    k.startsWith('ksfs_read_') ||
    k.startsWith('ksfs_done_') ||
    k.startsWith('ksfs_bm_')
  ));
  const vals = await cloudGetItems([...new Set([...baseKeys, ...extraKeys])]);
  if (!vals) return;
  try {
    const cloudTs = Number(vals.ksfs_updated || 0);
    const localTs = Number(userState.updatedAt || 0);
    const hasCloudCore = Boolean(
      vals.ksfs_done || vals.ksfs_bm || vals.ksfs_prefs ||
      extraKeys.some((k) => k.startsWith('ksfs_done_') || k.startsWith('ksfs_bm_'))
    );
    if (localTs > cloudTs && hasCloudCore) {
      // Локальная копия новее (предыдущая запись не дошла до облака) — не затираем, досылаем
      saveCoreState(false);
      return;
    }
    if (hasCloudCore || vals.ksfs_done || vals.ksfs_bm) {
      userState.done = loadShardedValue('ksfs_done', vals, false);
      userState.bookmarks = loadShardedValue('ksfs_bm', vals, true);
    }
    if (vals.ksfs_last) userState.lastCourse = vals.ksfs_last;
    if (vals.ksfs_last_note) userState.lastNote = vals.ksfs_last_note;
    if (vals.ksfs_prefs) userState.prefs = { fontSize: 17, theme: null, ...JSON.parse(vals.ksfs_prefs) };
    if (cloudTs) userState.updatedAt = cloudTs;
    extraKeys.forEach((k) => {
      if (!vals[k]) return;
      if (k.startsWith('ksfs_note_')) {
        userState.notes[k.slice('ksfs_note_'.length)] = JSON.parse(vals[k]);
      } else if (k.startsWith('ksfs_read_')) {
        userState.readPos[k.slice('ksfs_read_'.length)] = JSON.parse(vals[k]);
      }
    });
    writeLocalState();
  } catch (_) {}
}

function saveCoreState(bumpTs = true) {
  if (bumpTs) userState.updatedAt = Date.now();
  writeLocalState();
  if (!isInTelegram) return;
  saveShardedCloud('ksfs_done', userState.done);
  saveShardedCloud('ksfs_bm', userState.bookmarks);
  if (userState.lastCourse) cloudSetItem('ksfs_last', userState.lastCourse);
  if (userState.lastNote) cloudSetItem('ksfs_last_note', userState.lastNote);
  cloudSetItem('ksfs_prefs', JSON.stringify(userState.prefs));
  cloudSetItem('ksfs_updated', String(userState.updatedAt || Date.now()));
}

function saveReadPos(noteId, pos) {
  userState.readPos[noteId] = pos;
  userState.lastNote = noteId;
  writeLocalState();
  cloudSetItem(`ksfs_read_${noteId}`, JSON.stringify(pos));
  cloudSetItem('ksfs_last_note', noteId);
}

function getCourseNoteMap(courseId) {
  return userState.notes[courseId] || {};
}

function getNoteText(courseId, lessonKey = '_c') {
  const m = getCourseNoteMap(courseId);
  return m[lessonKey] || '';
}

function countCourseNotes(courseId) {
  const m = getCourseNoteMap(courseId);
  return Object.values(m).filter((v) => String(v || '').trim().length > 0).length;
}

function getAllSavedNotes() {
  const out = [];
  Object.entries(userState.notes || {}).forEach(([courseId, map]) => {
    Object.entries(map || {}).forEach(([lessonKey, text]) => {
      const clean = String(text || '').trim();
      if (!clean) return;
      out.push({ courseId, lessonKey, text: clean });
    });
  });
  return out;
}

function saveCourseLessonNote(courseId, lessonKey, text) {
  const prevMap = { ...getCourseNoteMap(courseId) };
  const nextMap = { ...prevMap };
  const trimmed = String(text || '').trim();
  if (trimmed) nextMap[lessonKey] = trimmed;
  else delete nextMap[lessonKey];

  const serialized = JSON.stringify(nextMap);
  if (Object.keys(nextMap).length && utf8Bytes(serialized) > NOTE_MAX_BYTES) {
    return { ok: false, bytes: utf8Bytes(serialized), error: `Превышен лимит облака Telegram для заметок этого курса (${utf8Bytes(serialized)} / ${NOTE_MAX_BYTES} Б). Сократите текст.` };
  }
  if (Object.keys(nextMap).length) {
    userState.notes[courseId] = nextMap;
    cloudSetItem(`ksfs_note_${courseId}`, serialized);
  } else {
    delete userState.notes[courseId];
    cloudRemoveItem(`ksfs_note_${courseId}`);
  }
  writeLocalState();
  return { ok: true, prevText: prevMap[lessonKey] || '' };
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

function getNoteMeta(id) {
  return NOTES_INDEX.find((n) => n.id === id) || null;
}

function lessonLabel(l) {
  if (l.title && !/^Урок\s*№?\s*\d+$/i.test(l.title.trim())) return `${l.n}. ${l.title}`;
  return `Урок ${l.n}`;
}

function courseProgress(c) {
  if (!c) return { done: 0, total: 0, pct: 0 };
  const total = c.lessons && c.lessons.length ? c.lessons.length : (c.lessons_count || 0);
  if (!total || !c.lessons || !c.lessons.length) return { done: 0, total, pct: 0 };
  const done = c.lessons.filter((l) => userState.done[`${c.id}:${l.n}`]).length;
  return { done, total, pct: Math.round((done / total) * 100) };
}

function normText(s) {
  return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[‘’'«»"()]/g, ' ');
}

function expandQuery(q) {
  const words = normText(q).trim().split(/\s+/).filter(Boolean);
  return words.map((w) => {
    const grp = SYNONYMS.find((g) => g.some((v) => v === w || (w.length >= 6 && v.length >= 6 && (v.startsWith(w) || w.startsWith(v)))));
    return grp ? [...new Set([w, ...grp])] : [w];
  });
}

function matchesExpanded(hay, expanded) {
  if (!expanded.length) return true;
  const n = normText(hay);
  return expanded.every((vars) => vars.some((v) => {
    if (v.length <= 5) {
      const re = new RegExp(`(?:^|[^а-яa-z0-9])${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^а-яa-z0-9])`, 'i');
      return re.test(n);
    }
    return n.includes(v);
  }));
}

function smartExcerpt(text, expanded, maxLen = 210) {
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
  const src = String(text == null ? '' : text);
  const terms = [...new Set(expanded.flat().filter((w) => w.length >= 3))].sort((a, b) => b.length - a.length);
  if (!terms.length) return esc(src);
  const ranges = [];
  const srcLow = src.toLowerCase();
  terms.forEach((rawTerm) => {
    const t = rawTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = rawTerm.length <= 4
      ? new RegExp(`(^|[^а-яёa-z0-9])(${t})(?=$|[^а-яёa-z0-9])`, 'gi')
      : new RegExp(`(${t})`, 'gi');
    let m;
    while ((m = re.exec(srcLow)) !== null) {
      const start = rawTerm.length <= 4 ? m.index + m[1].length : m.index;
      const word = rawTerm.length <= 4 ? m[2] : m[1];
      ranges.push([start, start + word.length]);
      if (m.index === re.lastIndex) re.lastIndex++;
    }
  });
  if (!ranges.length) return esc(src);
  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged = [];
  ranges.forEach(([s, e]) => {
    if (!merged.length || s > merged[merged.length - 1][1]) merged.push([s, e]);
    else if (e > merged[merged.length - 1][1]) merged[merged.length - 1][1] = e;
  });
  let out = '';
  let pos = 0;
  merged.forEach(([s, e]) => {
    if (s > pos) out += esc(src.slice(pos, s));
    out += `<mark>${esc(src.slice(s, e))}</mark>`;
    pos = e;
  });
  if (pos < src.length) out += esc(src.slice(pos));
  return out;
}

// Тема (с подавлением transition на 1 кадр) и синхронизация Telegram Bot API 8.0+
function setDarkTheme(isDark, instant = false) {
  const root = document.documentElement;
  if (instant) root.classList.add('no-theme-transition');
  root.classList.toggle('dark', isDark);
  const bgMeta = isDark ? '#181e1b' : '#ffffff';
  const meta = document.getElementById('themeColorMeta');
  if (meta) meta.setAttribute('content', bgMeta);
  if (tg) {
    try {
      if (typeof tg.setHeaderColor === 'function') tg.setHeaderColor(isDark ? '#181e1b' : '#ffffff');
      if (typeof tg.setBackgroundColor === 'function') tg.setBackgroundColor(isDark ? '#101412' : '#f5f2eb');
    } catch (_) {}
  }
  if (instant) {
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('no-theme-transition')));
  }
}

function applyReaderFontSize(size, persist = true) {
  const s = [15, 17, 19].includes(Number(size)) ? Number(size) : 17;
  userState.prefs.fontSize = s;
  document.documentElement.style.setProperty('--reader-font-size', `${s}px`);
  if (persist) saveCoreState();
}

function syncTelegramSafeAreas() {
  if (!tg) return;
  try {
    const r = document.documentElement.style;
    if (tg.safeAreaInset) {
      r.setProperty('--tg-safe-area-inset-top', `${tg.safeAreaInset.top || 0}px`);
      r.setProperty('--tg-safe-area-inset-bottom', `${tg.safeAreaInset.bottom || 0}px`);
      r.setProperty('--tg-safe-area-inset-left', `${tg.safeAreaInset.left || 0}px`);
      r.setProperty('--tg-safe-area-inset-right', `${tg.safeAreaInset.right || 0}px`);
    }
    if (tg.contentSafeAreaInset) {
      r.setProperty('--tg-content-safe-area-inset-top', `${tg.contentSafeAreaInset.top || 0}px`);
      r.setProperty('--tg-content-safe-area-inset-bottom', `${tg.contentSafeAreaInset.bottom || 0}px`);
    }
    if (tg.viewportStableHeight) {
      r.setProperty('--tg-viewport-stable-height', `${tg.viewportStableHeight}px`);
    }
  } catch (_) {}
}

function initTelegramBridge(onBack) {
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      if (typeof tg.disableVerticalSwipes === 'function') tg.disableVerticalSwipes();
      syncTelegramSafeAreas();
      setDarkTheme(tg.colorScheme === 'dark', false);
      tg.onEvent('themeChanged', () => setDarkTheme(tg.colorScheme === 'dark', true));
      tg.onEvent('safeAreaChanged', syncTelegramSafeAreas);
      tg.onEvent('contentSafeAreaChanged', syncTelegramSafeAreas);
      tg.onEvent('viewportChanged', syncTelegramSafeAreas);
      if (tg.BackButton) tg.BackButton.onClick(onBack);
    } catch (_) {}
  } else {
    const savedTheme = userState.prefs && userState.prefs.theme;
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    setDarkTheme(savedTheme ? savedTheme === 'dark' : prefersDark, false);
  }
}
