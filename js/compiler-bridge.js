/* Parent-side compiler bridge (main site).
 * Attach to a same-origin /playground iframe (or a playgroundofcodesquared frame)
 * and exchange versioned postMessage messages with exact origin checks.
 *
 *   var bridge = CSCompilerBridge.attach(frame, {
 *     origin: location.origin,              // expected child origin (exact)
 *     onReady: function () { bridge.loadCode({lang:'python', code:'print(1)'}); },
 *     onResult: function (r) { ... },
 *     onState: function (s) { ... }         // draft updates from the child
 *   });
 */
(function () {
  'use strict';

  var proto = window.CSCompilerProtocol;
  if (!proto) return;

  function attach(frame, opts) {
    opts = opts || {};
    var origin = opts.origin || location.origin;
    var allowed = [origin];
    var api = {};
    var ready = false;
    var readyQueue = [];

    function send(type, payload) {
      if (!frame || !frame.contentWindow) return;
      // Exact target origin: never '*'.
      frame.contentWindow.postMessage(proto.make(type, payload || {}), origin);
    }

    function onMessage(event) {
      if (!frame || event.source !== frame.contentWindow) return;
      if (!proto.isAllowedOrigin(event.origin, allowed)) return; // wrong origin ignored
      var msg = proto.parse(event.data);
      if (!msg) return;
      var p = msg.payload || {};
      if (msg.type === 'ready' || msg.type === 'pong') {
        ready = true;
        var q = readyQueue.slice();
        readyQueue = [];
        q.forEach(function (cb) { try { cb(); } catch (_) {} });
        if (opts.onReady) opts.onReady(p);
        return;
      }
      if (msg.type === 'loaded' && opts.onLoaded) opts.onLoaded(p);
      if (msg.type === 'run-result' && opts.onResult) opts.onResult(p);
      if (msg.type === 'state' && opts.onState) opts.onState(p);
      if (msg.type === 'input-wait' && opts.onInputWait) opts.onInputWait(p);
    }

    window.addEventListener('message', onMessage);

    api.loadCode = function (payload) { send('load-code', payload || {}); };
    api.run = function (problemId) { send('run', { problemId: problemId || null }); };
    api.stdin = function (text) { send('stdin', { text: text }); };
    api.stdinEof = function () { send('stdin', { eof: true }); };
    api.ping = function () { send('ping', {}); };
    api.whenReady = function (cb) {
      if (ready) { cb(); return; }
      readyQueue.push(cb);
      api.ping(); // ask the child to announce itself if it already loaded
    };
    api.isReady = function () { return ready; };
    api.destroy = function () { window.removeEventListener('message', onMessage); };
    return api;
  }

  window.CSCompilerBridge = { attach: attach };
})();
