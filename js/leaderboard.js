/* Leaderboard page: server-verified rankings from accepted judge verdicts. */
(function () {
  'use strict';
  var TIMEOUT_MS = 6000;
  function $(id) { return document.getElementById(id); }
  function skeleton() {
    var cell = function (w) { return '<td><span class="skeleton-line"' + (w ? ' style="width:' + w + 'px"' : '') + '></span></td>'; };
    var row = '<tr class="skeleton-row" aria-hidden="true">' + cell(24) + '<td><span class="skeleton-line"></span></td>' + cell(48) + cell(42) + cell(48) + '<td><span class="skeleton-line"></span></td></tr>';
    return row + row + row;
  }

  async function load() {
    var status = $('lbStatus'), rows = $('lbRows'), retry = $('lbRetry');
    status.textContent = 'Loading rankings...';
    status.className = 'status';
    retry.hidden = true;
    rows.setAttribute('aria-busy', 'true');
    rows.innerHTML = skeleton();
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timedOut = false;
    var timer = setTimeout(function () {
      timedOut = true;
      if (controller) controller.abort();
    }, TIMEOUT_MS);
    try {
      var opts = { headers: { accept: 'application/json' }, cache: 'no-store' };
      if (controller) opts.signal = controller.signal;
      var res = await fetch('/api/leaderboard', opts);
      var data = await res.json();
      clearTimeout(timer);
      if (!res.ok || data.ok === false) throw new Error((data && data.error) || ('HTTP ' + res.status));
      rows.setAttribute('aria-busy', 'false');
      if (data.rankingAvailable === false) {
        status.textContent = data.reason || 'Rankings are temporarily unavailable.';
        rows.innerHTML = '<tr class="lb-empty-row"><td colspan="6" class="muted">No verified rankings are published yet.</td></tr>';
        return;
      }
      var list = data.leaderboard || [];
      if (!list.length) {
        status.textContent = 'No verified solves yet. Submit a solution to appear on the leaderboard.';
        rows.innerHTML = '<tr class="lb-empty-row"><td colspan="6" class="muted">No entries yet.</td></tr>';
        return;
      }
      status.textContent = list.length + ' learner' + (list.length === 1 ? '' : 's') + ' ranked.';
      rows.innerHTML = list.map(function (r, i) {
        function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
        return '<tr><td data-label="Rank">' + (i + 1) + '</td>' +
          '<td data-label="Learner"><span style="font-weight:600">' + esc(r.display_name || r.username) + '</span><div class="small muted">@' + esc(r.username) + '</div></td>' +
          '<td data-label="XP">' + esc(r.xp || 0) + '</td>' +
          '<td data-label="Streak">' + esc(r.streak || 0) + 'd</td>' +
          '<td data-label="Solved">' + esc(r.solved_count || 0) + '</td>' +
          '<td data-label="Institution" class="muted">' + esc(r.institution || '—') + '</td></tr>';
      }).join('');
    } catch (err) {
      clearTimeout(timer);
      rows.setAttribute('aria-busy', 'false');
      status.textContent = (timedOut ? 'Loading the leaderboard timed out. ' : 'Could not load the leaderboard. ') + ((err && err.message) || 'Check your connection.');
      status.className = 'status err';
      rows.innerHTML = '<tr class="lb-empty-row"><td colspan="6" class="muted">Leaderboard unavailable. Practice and the compiler still work.</td></tr>';
      retry.hidden = false;
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    $('lbRetry').addEventListener('click', load);
    load();
  });
})();
