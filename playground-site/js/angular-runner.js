/* CODE SQUARED — AngularJS runner (AngularJS 1.8.3).
 *
 * Loads angular.min.js from jsDelivr inside a sandboxed iframe, exactly like
 * the React runner. The snippet mixes JS (module/controller definitions) and
 * HTML (the template); we split them: JS runs first, then the HTML is
 * injected and bootstrapped against the module the JS defined.
 *
 * Honest limitation: AngularJS is a legacy framework (EOL since 2022). Only
 * the core framework is loaded; no router or extra component libraries.
 * Renders in Visual output; console messages go to the terminal.
 */
(function () {
  'use strict';

  function appendLine(text) {
    if (window.CS_APP && window.CS_APP.appendOutput) window.CS_APP.appendOutput(text);
    else {
      var out = document.getElementById('output');
      if (out) out.textContent += text;
    }
  }

  function showCard(caption, bodyEl) {
    if (window.CS_APP && typeof window.CS_APP.makeVisualCard === 'function') {
      return window.CS_APP.makeVisualCard(caption, bodyEl, false);
    }
    var list = document.getElementById('visualList');
    var pane = document.getElementById('visualPane');
    var card = document.createElement('div');
    card.className = 'visual-card';
    var head = document.createElement('div');
    head.className = 'visual-card-head';
    var cap = document.createElement('span');
    cap.textContent = caption || '';
    head.appendChild(cap);
    card.appendChild(head);
    card.appendChild(bodyEl);
    if (list) { list.innerHTML = ''; list.appendChild(card); }
    if (pane) pane.hidden = false;
    return card;
  }

  /* Split mixed JS+HTML snippets: lines that begin with a tag are HTML. */
  function splitSource(source) {
    var js = [], html = [];
    String(source || '').split(/\r?\n/).forEach(function (line) {
      if (/^\s*</.test(line)) html.push(line);
      else js.push(line);
    });
    return { js: js.join('\n'), html: html.join('\n') };
  }

  async function runAngularJS(code) {
    var parts = splitSource(code);
    var moduleMatch = parts.js.match(/angular\.module\(\s*['"]([^'"]+)['"]\s*,\s*\[/);
    var moduleName = moduleMatch ? moduleMatch[1] : 'csApp';

    var bootstrapMsg = '[AngularJS] app running (' + moduleName + ').';
    var html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<style>body{margin:0;font-family:system-ui,sans-serif;background:#fff;color:#111;padding:16px}</style>' +
      '<script src="https://cdn.jsdelivr.net/npm/angular@1.8.3/angular.min.js"><\/script>' +
      '</head><body><div id="app"></div>' +
      '<script>' +
      'const _send=(t,p)=>parent.postMessage(Object.assign({type:t},p||{}),"*");' +
      'const console={log:(...a)=>_send("cs-angular-log",{args:a.map(String)}),error:(...a)=>_send("cs-angular-log",{args:["[error]",...a.map(String)]}),warn:(...a)=>_send("cs-angular-log",{args:["[warn]",...a.map(String)]}),info:(...a)=>_send("cs-angular-log",{args:a.map(String)})};' +
      'window.onerror=function(m){_send("cs-angular-log",{args:["[error]",String(m)]});};' +
      'try {\n' + parts.js.replace(/<\/script>/gi, '<\\/script>') + '\n} catch (e) { _send("cs-angular-log",{args:["[error] "+String(e&&e.message||e)]}); }\n' +
      'document.getElementById("app").innerHTML = ' + JSON.stringify(parts.html) + ';\n' +
      'try { angular.bootstrap(document.getElementById("app"), [' + JSON.stringify(moduleName) + ']); _send("cs-angular-log",{args:' + JSON.stringify([bootstrapMsg]) + '}); }\n' +
      'catch (e) { _send("cs-angular-log",{args:["[error] AngularJS bootstrap: "+String(e&&e.message||e)]}); }\n' +
      '<\/script></body></html>';

    var iframe = document.createElement('iframe');
    iframe.className = 'react-frame';
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.style.width = '100%';
    iframe.style.minHeight = '320px';
    iframe.style.border = '0';
    iframe.style.background = '#fff';
    iframe.style.borderRadius = '8px';

    var onMsg = function (e) {
      if (e.source !== iframe.contentWindow) return;
      var d = e.data || {};
      if (d.type === 'cs-angular-log') appendLine((d.args || []).join(' ') + '\n');
    };
    window.addEventListener('message', onMsg);

    showCard('AngularJS app', iframe);
    iframe.srcdoc = html;
    appendLine('[AngularJS] rendered in Visual output.\n');
    setTimeout(function () { window.removeEventListener('message', onMsg); }, 30000);
  }

  window.CS_AngularJS = { runAngularJS: runAngularJS };
})();
