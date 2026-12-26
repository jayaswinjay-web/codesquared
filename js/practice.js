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
  var pagerStatus = $('pagerStatus'), loadMoreBtn = $('loadMoreBtn');
  var PAGE_SIZE = 30;
  var limit = PAGE_SIZE;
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

  /* Workspace tabs: all problems (default), practice sheets, company-style sets. */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('[data-ptab]'));
  var panels = { problems: $('panelProblems'), sheets: $('panelSheets'), company: $('panelCompany') };
  var viewParam = params.get('view') || '';
  var initialView = activeSheet ? 'problems' : ((viewParam === 'sheets' || viewParam === 'company') ? viewParam : 'problems');

  function setView(view, updateUrl) {
    if (!panels[view]) view = 'problems';
    tabs.forEach(function (tab) {
      var on = tab.getAttribute('data-ptab') === view;
      tab.classList.toggle('active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) tab.removeAttribute('tabindex'); else tab.setAttribute('tabindex', '-1');
    });
    Object.keys(panels).forEach(function (key) { if (panels[key]) panels[key].hidden = key !== view; });
    if (updateUrl) {
      try {
        var u = new URL(location.href);
        if (view === 'problems') u.searchParams.delete('view'); else u.searchParams.set('view', view);
        history.replaceState(null, '', u.pathname + u.search + u.hash);
      } catch (_) {}
    }
  }
  tabs.forEach(function (tab, idx) {
    tab.addEventListener('click', function () { setView(tab.getAttribute('data-ptab'), true); });
    tab.addEventListener('keydown', function (ev) {
      var next = -1;
      if (ev.key === 'ArrowRight') next = (idx + 1) % tabs.length;
      else if (ev.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
      else if (ev.key === 'Home') next = 0;
      else if (ev.key === 'End') next = tabs.length - 1;
      if (next >= 0) {
        ev.preventDefault();
        tabs[next].focus();
        setView(tabs[next].getAttribute('data-ptab'), true);
      }
    });
  });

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

  function apply(resetLimit) {
    if (resetLimit) limit = PAGE_SIZE;
    var q = (qEl && qEl.value || '').toLowerCase().trim();
    var d = diffEl ? diffEl.value : '';
    var t = topicEl ? topicEl.value : '';
    var sf = statusEl ? statusEl.value : '';
    var lf = langEl ? langEl.value : '';
    var matched = 0, shown = 0;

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
      if (visible) {
        var idx = matched;
        matched++;
        row.hidden = idx >= limit;
        if (idx < limit) shown++;
      } else {
        row.hidden = true;
      }
    });

    var suffix = activeSheet ? ' in ' + (sheetNames[activeSheet] || activeSheet) : '';
    if (countEl) {
      countEl.textContent = matched + ' problem' + (matched === 1 ? '' : 's') + suffix;
    }
    if (pagerStatus) {
      pagerStatus.textContent = matched
        ? 'Showing ' + shown + ' of ' + matched + ' problem' + (matched === 1 ? '' : 's') + suffix + '.'
        : '';
    }
    if (loadMoreBtn) {
      loadMoreBtn.hidden = shown >= matched;
      if (shown < matched) loadMoreBtn.textContent = 'Show ' + Math.min(PAGE_SIZE, matched - shown) + ' more';
    }
    if (emptyRow) emptyRow.hidden = matched !== 0;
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
    el.addEventListener('input', function () { apply(true); });
    el.addEventListener('change', function () { apply(true); });
  });
  if (loadMoreBtn) loadMoreBtn.addEventListener('click', function () {
    limit += PAGE_SIZE;
    apply(false);
    if (loadMoreBtn.hidden) {
      var focusTarget = $('count');
      if (focusTarget) { focusTarget.setAttribute('tabindex', '-1'); focusTarget.focus({ preventScroll: true }); }
    }
  });

  setView(initialView, false);
  renderStatus();
  renderSheetProgress();
  apply(true);

  // Signed-in learners: merge verified account progress (solves, bookmarks)
  // so practice status and sheet progress match across devices.
  if (window.CodeSquaredAuth && typeof window.CodeSquaredAuth.api === 'function' && window.CodeSquared) {
    window.CodeSquaredAuth.api('/api/progress').then(function (data) {
      if (!data || !data.progress) return;
      CodeSquared.mergeAccountProgress(data.progress);
      renderStatus();
      renderSheetProgress();
      apply(false);
    }).catch(function () { /* local progress still works */ });
  }
})();
