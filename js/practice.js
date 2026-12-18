/* Practice explorer: filters the prerendered problem table (no network required).
 * Rows are generated at build time from data/problems.json so the list also
 * works with JavaScript disabled. JS only adds filtering + local status.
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
      var visible = true;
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

    if (countEl) countEl.textContent = shown + ' problem' + (shown === 1 ? '' : 's');
    if (emptyRow) emptyRow.hidden = shown !== 0;
  }

  [qEl, diffEl, topicEl, statusEl, langEl].filter(Boolean).forEach(function (el) {
    el.addEventListener('input', apply);
    el.addEventListener('change', apply);
  });

  // Deep-link a language filter, e.g. /practice?lang=python
  try {
    var qlang = new URLSearchParams(location.search).get('lang');
    if (qlang && langEl) {
      if (qlang === 'node') qlang = 'javascript';
      langEl.value = qlang;
    }
  } catch (_) {}

  renderStatus();
  apply();
})();
