/* CODE SQUARED compiler postMessage contract (version 1).
 * Shared by the main site (parent) and the compiler (child iframe).
 * Works in the browser (window.CSCompilerProtocol) and in Node (module.exports)
 * so the origin/schema rules can be unit-tested without a browser.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CSCompilerProtocol = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var NS = 'code_squared_compiler';
  var V = 1;

  // Message types that are part of the v1 schema.
  var TYPES = {
    'ready': true,        // child -> parent: compiler loaded
    'load-code': true,    // parent -> child: {lang, code, problemId?, title?}
    'loaded': true,       // child -> parent: code was loaded
    'run': true,          // parent -> child: run current code {problemId?}
    'run-result': true,   // child -> parent: {lang, problemId?, status, stdout, busy:false}
    'stdin': true,        // parent -> child: {text} submit one stdin line; {eof:true} sends EOF
    'input-wait': true,   // child -> parent: the program is waiting for an input line
    'state': true,        // child -> parent: {lang, code} draft state (debounced)
    'ping': true,         // parent -> child
    'pong': true          // child -> parent
  };

  var LANGS = ['python', 'c', 'cpp', 'java', 'csharp', 'node', 'react', 'jts',
    'go', 'rust', 'typescript', 'php', 'kotlin', 'r', 'scala', 'sql', 'oracle', 'angular', 'pypy'];

  // Origins are matched exactly. 'null' (opaque/sandboxed origins) is rejected.
  function isAllowedOrigin(origin, allowed) {
    if (!origin || origin === 'null') return false;
    return (allowed || []).indexOf(origin) !== -1;
  }

  function isLang(lang) { return LANGS.indexOf(lang) !== -1; }

  function make(type, payload) {
    return { ns: NS, v: V, type: type, payload: payload || {} };
  }

  // Returns {type, payload} or null for anything that is not a valid v1 message.
  function parse(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    if (data.ns !== NS || data.v !== V) return null;
    if (!TYPES[data.type]) return null;
    var payload = (data.payload && typeof data.payload === 'object' && !Array.isArray(data.payload)) ? data.payload : {};
    return { type: data.type, payload: payload };
  }

  return {
    NS: NS,
    V: V,
    LANGS: LANGS,
    isAllowedOrigin: isAllowedOrigin,
    isLang: isLang,
    make: make,
    parse: parse
  };
});
