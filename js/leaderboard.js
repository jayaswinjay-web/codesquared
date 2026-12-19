/* Leaderboard page: server-verified rankings from accepted judge verdicts. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }

  async function load() {
    var status = $('lbStatus'), rows = $('lbRows'), retry = $('lbRetry');
    status.textContent = 'Loading rankings...';
    status.className = 'status';
    retry.hidden = true;
    try {
      var res = await fetch('/api/leaderboard', { headers: { accept: 'application/json' }, cache: 'no-store' });
      var data = await res.json();
      if (!res.ok || data.ok === false) throw new Error((data && data.error) || ('HTTP ' + res.status));
      if (data.rankingAvailable === false) {
        status.textContent = data.reason || 'Rankings are temporarily unavailable.';
        rows.innerHTML = '<tr><td colspan="6" class="muted">No verified rankings are published yet.</td></tr>';
        return;
      }
      var list = data.leaderboard || [];
      if (!list.length) {
        status.textContent = 'No verified solves yet. Submit a solution to appear on the leaderboard.';
        rows.innerHTML = '<tr><td colspan="6" class="muted">No entries yet.</td></tr>';
        return;
      }
      status.textContent = list.length + ' learner' + (list.length === 1 ? '' : 's') + ' ranked.';
      rows.innerHTML = list.map(function (r, i) {
        function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
        return '<tr><td>' + (i + 1) + '</td>' +
          '<td><span style="font-weight:600">' + esc(r.display_name || r.username) + '</span><div class="small muted">@' + esc(r.username) + '</div></td>' +
          '<td>' + esc(r.xp || 0) + '</td>' +
          '<td>' + esc(r.streak || 0) + 'd</td>' +
          '<td>' + esc(r.solved_count || 0) + '</td>' +
          '<td class="muted">' + esc(r.institution || '—') + '</td></tr>';
      }).join('');
    } catch (err) {
      status.textContent = 'Could not load the leaderboard. ' + ((err && err.message) || 'Check your connection.');
      status.className = 'status err';
      rows.innerHTML = '<tr><td colspan="6" class="muted">Leaderboard unavailable. Practice and the compiler still work.</td></tr>';
      retry.hidden = false;
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    $('lbRetry').addEventListener('click', load);
    load();
  });
})();
