/* Practice explorer: filters the prerendered problem table (no network required).
 * Rows are generated at build time from data/problems.json so the list also
 * works with JavaScript disabled. JS adds filtering, practice sheets, local
 * status and merges verified account progress when signed in.
 */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  var rowsEl = $('rows');
  if (!rowsEl) return;

  var qEl = $('q'), diffEl = $('difficulty'), topicEl = $('topic'),
      statusEl = $('statusFilter'), langEl = $('langFilter'), countEl = $('count');
  var emptyRow = $('emptyRow');
  var rows = Array.prototype.slice.call(rowsEl.querySelectorAll('tr[data-id]'));
  var sheetCards = Array.prototype.slice.call(document.querySelectorAll('[data-sheet-card]'));
  var sheetNames = {};
  sheetCards.forEach(function (card) {
    var id = card.getAttribute('data-sheet-card');
    if (id) sheetNames[id] = card.getAttribute('data-sheet-name') || id;
  });

  var params = new URLSearchParams(location.search);
  // Legacy sidebar link: /practice?tab=interview now lives on its own page.
  if (params.get('tab') === 'interview') {
    location.replace('/interview');
    return;
  }
  var activeSheet = params.get('sheet') || '';
  if (activeSheet && !sheetNames[activeSheet]) activeSheet = '';

  function isSolved(id) { return window.CodeSquared ? CodeSquared.isSolved(id) : false; }
  function isBookmarked(id) { return window.CodeSquared ? CodeSquared.isBookmarked(id) : false; }

  function renderStatus() {
    rows.forEach(function (row) {
      var cell = row.querySelector('[data-status]');
      if (!cell) return;
      var id = row.getAttribute('data-id');
      var html = isSolved(id) ? '<span class="pill easy">Solved</span>' : '<span class="pill">Open</span>';
      if (isBookmarked(id)) html += ' <span class="pill">Saved</span>';
      cell.innerHTML = html;
    });
  }

  function renderSheetProgress() {
    sheetCards.forEach(function (card) {
      var sheetId = card.getAttribute('data-sheet-card');
      var progressEl = card.querySelector('[data-sheet-progress]');
      if (!progressEl || !sheetId) return;
      var inSheet = rows.filter(function (row) {
        return (' ' + (row.getAttribute('data-sheets') || '') + ' ').indexOf(' ' + sheetId + ' ') !== -1;
      });
      var solved = inSheet.filter(function (row) { return isSolved(row.getAttribute('data-id')); }).length;
      progressEl.textContent = solved + ' of ' + inSheet.length + ' solved';
    });
  }

  function renderActiveSheet(shown) {
    var bar = $('activeSheetBar');
    var text = $('activeSheetText');
    if (!bar || !text) return;
    document.body.classList.toggle('has-active-sheet', !!activeSheet);
    if (!activeSheet) { bar.hidden = true; return; }
    var total = rows.filter(function (row) {
      return (' ' + (row.getAttribute('data-sheets') || '') + ' ').indexOf(' ' + activeSheet + ' ') !== -1;
    }).length;
    var solved = rows.filter(function (row) {
      return (' ' + (row.getAttribute('data-sheets') || '') + ' ').indexOf(' ' + activeSheet + ' ') !== -1 && isSolved(row.getAttribute('data-id'));
    }).length;
    text.textContent = 'Practice sheet: ' + (sheetNames[activeSheet] || activeSheet) + ' — showing ' + shown + ' of ' + total + ' problems (' + solved + ' solved).';
    bar.hidden = false;
  }

  function apply() {
    var q = (qEl && qEl.value || '').toLowerCase().trim();
    var d = diffEl ? diffEl.value : '';
    var t = topicEl ? topicEl.value : '';
    var sf = statusEl ? statusEl.value : '';
    var lf = langEl ? langEl.value : '';
    var shown = 0;

    rows.forEach(function (row) {
      var id = row.getAttribute('data-id');
      var hay = (row.getAttribute('data-search') || '').toLowerCase();
      var langs = (row.getAttribute('data-langs') || '').split(/\s+/);
      var sheets = ' ' + (row.getAttribute('data-sheets') || '') + ' ';
      var visible = true;
      if (activeSheet && sheets.indexOf(' ' + activeSheet + ' ') === -1) visible = false;
      if (q && hay.indexOf(q) === -1) visible = false;
      if (d && row.getAttribute('data-difficulty') !== d) visible = false;
      if (t && (' ' + (row.getAttribute('data-topics') || '') + ' ').indexOf(' ' + t + ' ') === -1) visible = false;
      if (lf && langs.indexOf(lf) === -1) visible = false;
      if (sf === 'solved' && !isSolved(id)) visible = false;
      if (sf === 'unsolved' && isSolved(id)) visible = false;
      if (sf === 'bookmarked' && !isBookmarked(id)) visible = false;
      row.hidden = !visible;
      if (visible) shown++;
    });

    if (countEl) {
      countEl.textContent = shown + ' problem' + (shown === 1 ? '' : 's') +
        (activeSheet ? ' in ' + (sheetNames[activeSheet] || activeSheet) : '');
    }
    if (emptyRow) emptyRow.hidden = shown !== 0;
    renderActiveSheet(shown);
  }

  /* Deep-link filters, e.g. /practice?lang=python&topic=Arrays&sheet=arrays-core */
  try {
    var qlang = params.get('lang');
    if (qlang && langEl) {
      if (qlang === 'node') qlang = 'javascript';
      langEl.value = qlang;
    }
    var qtopic = params.get('topic');
    if (qtopic && topicEl) topicEl.value = qtopic;
    var qdiff = params.get('difficulty');
    if (qdiff && diffEl) diffEl.value = qdiff;
    var qstatus = params.get('status');
    if (qstatus && statusEl) statusEl.value = qstatus;
    var qquery = params.get('q');
    if (qquery && qEl) qEl.value = qquery;
  } catch (_) {}

  [qEl, diffEl, topicEl, statusEl, langEl].filter(Boolean).forEach(function (el) {
    el.addEventListener('input', apply);
    el.addEventListener('change', apply);
  });

  renderStatus();
  renderSheetProgress();
  apply();

  // Signed-in learners: merge verified account progress (solves, bookmarks)
  // so practice status and sheet progress match across devices.
  if (window.CodeSquaredAuth && typeof window.CodeSquaredAuth.api === 'function' && window.CodeSquared) {
    window.CodeSquaredAuth.api('/api/progress').then(function (data) {
      if (!data || !data.progress) return;
      CodeSquared.mergeAccountProgress(data.progress);
      renderStatus();
      renderSheetProgress();
      apply();
    }).catch(function () { /* local progress still works */ });
  }
})();
