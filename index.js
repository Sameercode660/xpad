(function () {
  'use strict';

  const STORAGE_KEY = 'notebook.notes.v1';
  const CHIP_COLORS = ['tab-a', 'tab-b', 'tab-c', 'tab-d', 'tab-e'];

  const tabList     = document.getElementById('tabList');
  const titleInput  = document.getElementById('titleInput');
  const bodyInput   = document.getElementById('bodyInput');
  const statusText  = document.getElementById('statusText');
  const wordCountEl = document.getElementById('wordCount');
  const deleteBtn   = document.getElementById('deleteBtn');
  const newNoteBtn  = document.getElementById('newNoteBtn');
  const emptyNewBtn = document.getElementById('emptyNewBtn');
  const searchInput = document.getElementById('searchInput');
  const emptyState  = document.getElementById('emptyState');
  const pageWrap    = document.querySelector('.page-wrap');

  /** @type {{id:string, title:string, body:string, updatedAt:number, chip:string}[]} */
  let notes = [];
  let activeId = null;
  let saveTimer = null;
  let searchQuery = '';

  /* ---------------- storage ---------------- */

  function loadNotes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed;
    } catch (err) {
      console.error('Could not read notes from localStorage:', err);
      return [];
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
      return true;
    } catch (err) {
      console.error('Could not save notes to localStorage:', err);
      return false;
    }
  }

  /* ---------------- helpers ---------------- */

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function pickChip(index) {
    return CHIP_COLORS[index % CHIP_COLORS.length];
  }

  function wordCount(text) {
    const trimmed = text.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }

  function formatTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return d.toLocaleString(undefined, {
      month: 'short', day: 'numeric',
      hour: 'numeric', minute: '2-digit'
    });
  }

  function getActiveNote() {
    return notes.find(n => n.id === activeId) || null;
  }

  /* ---------------- rendering ---------------- */

  function renderTabs() {
    tabList.innerHTML = '';

    const query = searchQuery.trim().toLowerCase();
    const visible = notes
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter(n => {
        if (!query) return true;
        return (n.title || '').toLowerCase().includes(query) ||
               (n.body || '').toLowerCase().includes(query);
      });

    visible.forEach((note) => {
      const idx = notes.findIndex(n => n.id === note.id);
      const btn = document.createElement('button');
      btn.className = 'tab' + (note.id === activeId ? ' active' : '');
      btn.style.setProperty('--chip', `var(--${pickChip(idx)})`);
      btn.setAttribute('data-id', note.id);

      const chip = document.createElement('span');
      chip.className = 'tab-chip';

      const textWrap = document.createElement('span');
      textWrap.className = 'tab-text';

      const titleEl = document.createElement('span');
      titleEl.className = 'tab-title';
      titleEl.textContent = note.title || 'Untitled note';

      const previewEl = document.createElement('span');
      previewEl.className = 'tab-preview';
      previewEl.textContent = (note.body || '').replace(/\s+/g, ' ').trim() || 'No additional text';

      textWrap.appendChild(titleEl);
      textWrap.appendChild(previewEl);
      btn.appendChild(chip);
      btn.appendChild(textWrap);

      btn.addEventListener('click', () => selectNote(note.id));
      tabList.appendChild(btn);
    });
  }

  function renderEditor() {
    const note = getActiveNote();

    if (!note) {
      pageWrap.hidden = true;
      emptyState.hidden = notes.length !== 0;
      // if there are notes but none active (e.g. filtered away), still hide editor
      if (notes.length !== 0) {
        pageWrap.hidden = true;
        emptyState.hidden = true;
      }
      return;
    }

    emptyState.hidden = true;
    pageWrap.hidden = false;

    titleInput.value = note.title || '';
    bodyInput.value = note.body || '';
    updateStatus(note);
  }

  function updateStatus(note) {
    wordCountEl.textContent = `${wordCount(note.body || '')} word${wordCount(note.body || '') === 1 ? '' : 's'}`;
    statusText.textContent = note.updatedAt
      ? `Saved ${formatTime(note.updatedAt)}`
      : 'All changes saved';
  }

  /* ---------------- actions ---------------- */

  function selectNote(id) {
    activeId = id;
    renderTabs();
    renderEditor();
  }

  function createNote(focus = true) {
    const note = {
      id: uid(),
      title: '',
      body: '',
      updatedAt: Date.now()
    };
    notes.unshift(note);
    persist();
    activeId = note.id;
    renderTabs();
    renderEditor();
    if (focus) titleInput.focus();
  }

  function deleteActiveNote() {
    const note = getActiveNote();
    if (!note) return;
    const ok = window.confirm(`Delete "${note.title || 'Untitled note'}"? This can't be undone.`);
    if (!ok) return;

    notes = notes.filter(n => n.id !== note.id);
    persist();

    if (notes.length) {
      activeId = notes.slice().sort((a, b) => b.updatedAt - a.updatedAt)[0].id;
    } else {
      activeId = null;
    }
    renderTabs();
    renderEditor();
  }

  function scheduleSave() {
    statusText.textContent = 'Saving…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const note = getActiveNote();
      if (!note) return;
      note.title = titleInput.value;
      note.body = bodyInput.value;
      note.updatedAt = Date.now();
      const ok = persist();
      statusText.textContent = ok ? `Saved ${formatTime(note.updatedAt)}` : 'Could not save — storage may be full';
      wordCountEl.textContent = `${wordCount(note.body)} word${wordCount(note.body) === 1 ? '' : 's'}`;
      renderTabs(); // keep sidebar preview / order in sync
      // re-mark active after re-render since renderTabs rebuilds DOM
      const activeBtn = tabList.querySelector(`[data-id="${activeId}"]`);
      if (activeBtn) activeBtn.classList.add('active');
    }, 400);
  }

  /* ---------------- events ---------------- */

  titleInput.addEventListener('input', scheduleSave);
  bodyInput.addEventListener('input', scheduleSave);
  deleteBtn.addEventListener('click', deleteActiveNote);
  newNoteBtn.addEventListener('click', () => createNote(true));
  emptyNewBtn.addEventListener('click', () => createNote(true));

  searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderTabs();
  });

  // Save immediately before the page unloads, in case the debounce hasn't fired.
  window.addEventListener('beforeunload', () => {
    const note = getActiveNote();
    if (!note) return;
    note.title = titleInput.value;
    note.body = bodyInput.value;
    note.updatedAt = Date.now();
    persist();
  });

  // Keyboard shortcut: Ctrl/Cmd + N for a new note
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
      e.preventDefault();
      createNote(true);
    }
  });

  /* ---------------- init ---------------- */

  function init() {
    notes = loadNotes();

    if (notes.length) {
      activeId = notes.slice().sort((a, b) => b.updatedAt - a.updatedAt)[0].id;
      renderTabs();
      renderEditor();
    } else {
      pageWrap.hidden = true;
      emptyState.hidden = false;
    }
  }

  init();
})();
