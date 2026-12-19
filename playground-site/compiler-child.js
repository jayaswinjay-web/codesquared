/* Compiler-side (child iframe) postMessage bridge.
 * Loaded AFTER app.js on playground.html (main site) and editor.html (compiler site).
 * It only touches the DOM the app already exposes, so no runtime code changes.
 *
 * Security:
 *  - accepts messages only from window.parent and only from an allowed origin
 *  - replies to the exact event.origin (never '*')
 *  - ignores anything that is not a valid v1 message (see compiler-protocol.js)
 */
(function () {
  'use strict';

  var proto = window.CSCompilerProtocol;
  if (!proto) return;

  // The compiler trusts its own origin (same-origin embeds) and the main site.
  var MAIN_ORIGIN = 'https://codesquared.pages.dev';
  var ALLOWED = [location.origin, MAIN_ORIGIN];

  function $(id) { return document.getElementById(id); }

  function parentOrigin() {
    // Used only for the initial ready/state messages; replies use event.origin.
    try {
      if (document.referrer) {
        var o = new URL(document.referrer).origin;
        if (proto.isAllowedOrigin(o, ALLOWED)) return o;
      }
    } catch (_) {}
    return location.origin;
  }

  function embedded() { return window.parent && window.parent !== window; }

  function post(origin, type, payload) {
    if (!embedded()) return;
    if (!proto.isAllowedOrigin(origin, ALLOWED)) return;
    try { window.parent.postMessage(proto.make(type, payload || {}), origin); } catch (_) {}
  }

  function currentLang() {
    var active = document.querySelector('.lang-tab.active');
    if (active) return active.getAttribute('data-lang') || '';
    var m = /^main\.([a-z]+)/.exec(($('fileName') || {}).textContent || '');
    return m ? m[1] : '';
  }

  function setEditor(code) {
    var ed = $('editor');
    if (!ed) return;
    ed.value = String(code == null ? '' : code);
    try { ed.dispatchEvent(new Event('input', { bubbles: true })); } catch (_) {}
    try { ed.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
  }

  function selectLang(lang) {
    if (!lang || !proto.isLang(lang)) return;
    if (currentLang() === lang) return;
    var tab = document.querySelector('.lang-tab[data-lang="' + lang + '"]');
    if (tab) tab.click();
  }

  /* ---- run lifecycle (watch the app's own busy flag) ---- */
  var runRequest = null; // {origin, problemId, timer}
  var runBtn = null;

  function finishRun() {
    if (!runRequest) return;
    var req = runRequest;
    runRequest = null;
    if (req.timer) clearTimeout(req.timer);
    var out = $('output');
    var status = $('status');
    post(req.origin, 'run-result', {
      lang: currentLang(),
      problemId: req.problemId || null,
      status: status ? String(status.textContent || '') : '',
      stdout: out ? String(out.textContent || '') : '',
      busy: false
    });
  }

  function watchRunButton() {
    runBtn = $('runBtn');
    if (!runBtn || !window.MutationObserver) return;
    var obs = new MutationObserver(function () {
      var busy = runBtn.getAttribute('aria-busy') === 'true';
      if (!busy && runRequest) finishRun();
    });
    obs.observe(runBtn, { attributes: true, attributeFilter: ['aria-busy'] });
  }

  function startRun(origin, problemId) {
    var btn = $('runBtn');
    if (!btn) return;
    if (runRequest && runRequest.timer) clearTimeout(runRequest.timer);
    runRequest = { origin: origin, problemId: problemId || null, timer: null };
    // Safety timeout: never leave the parent waiting forever.
    runRequest.timer = setTimeout(finishRun, 120000);
    btn.click();
    // If the run finished synchronously the observer may have already fired.
    if (btn.getAttribute('aria-busy') !== 'true') {
      setTimeout(function () { if (runRequest) finishRun(); }, 1500);
    }
  }

  function sendStdin(text) {
    var row = $('termInputRow');
    var input = $('termInput');
    if (!input || (row && row.hidden)) return false;
    input.value = String(text == null ? '' : text);
    try { input.focus(); } catch (_) {}
    var ev;
    try {
      ev = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true });
    } catch (_) {
      ev = document.createEvent('Event');
      ev.initEvent('keydown', true, true);
      ev.key = 'Enter';
    }
    input.dispatchEvent(ev);
    return true;
  }

  function sendEof() {
    var btn = $('termEofBtn');
    if (!btn) return false;
    btn.click();
    return true;
  }

  /* Tell the parent when the program is waiting for an input line so it can
   * drive automated sample tests from the problem page. */
  var lastWaiting = null;
  function watchInputRow() {
    var row = $('termInputRow');
    if (!row || !window.MutationObserver) return;
    var obs = new MutationObserver(function () {
      var waiting = row.hidden === false;
      if (waiting === lastWaiting) return;
      lastWaiting = waiting;
      if (waiting) post(parentOrigin(), 'input-wait', { lang: currentLang() });
    });
    obs.observe(row, { attributes: true, attributeFilter: ['hidden'] });
    lastWaiting = row.hidden === false;
  }

  /* ---- draft state (debounced) ---- */
  var stateTimer = null;
  function watchEditor() {
    var ed = $('editor');
    if (!ed) return;
    ed.addEventListener('input', function () {
      if (!embedded()) return;
      if (stateTimer) clearTimeout(stateTimer);
      stateTimer = setTimeout(function () {
        post(parentOrigin(), 'state', { lang: currentLang(), code: ed.value });
      }, 500);
    });
  }

  window.addEventListener('message', function (event) {
    if (!embedded()) return;
    if (event.source !== window.parent) return;                 // only our parent frame
    if (!proto.isAllowedOrigin(event.origin, ALLOWED)) return;  // exact origin allow-list
    var msg = proto.parse(event.data);
    if (!msg) return;
    var p = msg.payload || {};

    if (msg.type === 'ping') { post(event.origin, 'pong', { lang: currentLang() }); return; }

    if (msg.type === 'load-code') {
      var lang = proto.isLang(p.lang) ? p.lang : currentLang();
      selectLang(lang);
      // Let the app's language switch settle, then inject the code.
      setTimeout(function () {
        setEditor(p.code || '');
        post(event.origin, 'loaded', { lang: currentLang(), problemId: p.problemId || null, title: p.title || '' });
      }, 80);
      return;
    }

    if (msg.type === 'run') { startRun(event.origin, p.problemId); return; }
    if (msg.type === 'stdin') {
      if (p.eof) sendEof();
      else sendStdin(p.text);
      return;
    }
  });

  function init() {
    watchRunButton();
    watchEditor();
    watchInputRow();
    if (embedded()) {
      // Give app.js a moment to finish its own init before announcing ready.
      setTimeout(function () {
        post(parentOrigin(), 'ready', { lang: currentLang(), v: proto.V });
      }, 250);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
