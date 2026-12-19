/* CODE SQUARED — SQL engine (SQLite compiled to WebAssembly).
 *
 * Loads sql.js from the jsDelivr CDN on first use and runs whole scripts
 * statement by statement, printing each result set as a text table in the
 * terminal. Also hosts the Oracle SQL compatibility layer used by the Oracle
 * tab: common Oracle syntax is translated to the equivalent SQLite before
 * execution (see oracleToSqlite). PL/SQL blocks and Oracle-only features that
 * cannot be translated are reported as clear errors instead of being faked.
 *
 * Exposed as window.CS_SQL_ENGINE; loaded before js/runtimes-extra.js.
 */
(function () {
  'use strict';

  var SQLJS_VERSION = '1.17.0';
  var SQLJS_BASE = 'https://cdn.jsdelivr.net/npm/sql.js@' + SQLJS_VERSION + '/dist/';

  var db = null;
  var loadPromise = null;

  function loadScriptOnce(url) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[data-cs-src="' + url + '"]');
      if (existing) {
        if (existing.getAttribute('data-cs-state') === 'done') { resolve(); return; }
        existing.addEventListener('load', function () { resolve(); });
        existing.addEventListener('error', function () { reject(new Error('Failed to load ' + url)); });
        return;
      }
      var s = document.createElement('script');
      s.src = url;
      s.async = true;
      s.setAttribute('data-cs-src', url);
      s.addEventListener('load', function () { s.setAttribute('data-cs-state', 'done'); resolve(); });
      s.addEventListener('error', function () { reject(new Error('Failed to load ' + url)); });
      document.head.appendChild(s);
    });
  }

  function ensure() {
    if (db) return Promise.resolve(db);
    if (loadPromise) return loadPromise;
    loadPromise = loadScriptOnce(SQLJS_BASE + 'sql-wasm.js').then(function () {
      if (typeof window.initSqlJs !== 'function') throw new Error('SQL engine script did not initialise');
      return window.initSqlJs({ locateFile: function (file) { return SQLJS_BASE + file; } });
    }).then(function (SQL) {
      db = new SQL.Database();
      return db;
    });
    return loadPromise;
  }

  function reset() {
    if (db) { try { db.close(); } catch (e) { /* ignore */ } }
    db = null;
    loadPromise = null;
  }

  /* ---------------- statement splitting ----------------
     Splits a script into individual statements on ';' while respecting
     string literals, quoted identifiers, line and block comments. */
  function splitStatements(sql) {
    var out = [];
    var cur = '';
    var i = 0;
    var n = sql.length;
    while (i < n) {
      var c = sql[i];
      var c2 = sql.substr(i, 2);
      if (c2 === '--') { var nl = sql.indexOf('\n', i); i = nl < 0 ? n : nl; cur += '\n'; continue; }
      if (c2 === '/*') { var end = sql.indexOf('*/', i + 2); i = end < 0 ? n : end + 2; cur += ' '; continue; }
      if (c === "'" || c === '"' || c === '`') {
        var j = i + 1;
        while (j < n) {
          if (sql[j] === c) {
            if (sql[j + 1] === c) { j += 2; continue; } // escaped quote
            break;
          }
          j++;
        }
        cur += sql.slice(i, Math.min(j + 1, n));
        i = j + 1;
        continue;
      }
      if (c === ';') {
        if (cur.trim()) out.push(cur.trim());
        cur = '';
        i++;
        continue;
      }
      cur += c;
      i++;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  /* ---------------- result table formatting ---------------- */
  function pad(s, w) {
    s = String(s);
    while (s.length < w) s += ' ';
    return s;
  }

  function formatTable(columns, values) {
    if (!columns.length) return '';
    var widths = columns.map(function (c) { return String(c).length; });
    values.forEach(function (row) {
      row.forEach(function (v, idx) {
        var len = v === null || v === undefined ? 4 : String(v).length;
        if (len > widths[idx]) widths[idx] = len;
      });
    });
    var lines = [];
    var sep = widths.map(function (w) { return new Array(w + 1).join('-'); }).join('-+-');
    lines.push(widths.map(function (w, i) { return pad(columns[i], w); }).join(' | '));
    lines.push(sep);
    values.forEach(function (row) {
      lines.push(widths.map(function (w, i) {
        var v = row[i];
        return pad(v === null || v === undefined ? 'NULL' : v, w);
      }).join(' | '));
    });
    lines.push('(' + values.length + ' row' + (values.length === 1 ? '' : 's') + ')');
    return lines.join('\n') + '\n';
  }

  /* ---------------- Oracle SQL compatibility layer ----------------
     Translates widely used Oracle syntax into SQLite. Anything that cannot be
     translated faithfully is reported through the unsupported array. */
  function oracleToSqlite(sql) {
    var unsupported = [];
    var out = sql;

    function note(feature) { if (unsupported.indexOf(feature) < 0) unsupported.push(feature); }

    if (/\bCONNECT\s+BY\b/i.test(out)) note('CONNECT BY hierarchical queries');
    if (/\bSTART\s+WITH\b/i.test(out)) note('START WITH hierarchical queries');
    if (/\bDBMS_OUTPUT\b/i.test(out)) note('DBMS_OUTPUT (PL/SQL package)');
    if (/\b(PROCEDURE|FUNCTION|DECLARE|BEGIN\b[\s\S]*\bEND\b)\s*;?/i.test(out) && /\bBEGIN\b/.test(out)) {
      note('PL/SQL blocks (BEGIN ... END)');
    }
    if (/\(\s*\+/.test(out)) note('Oracle outer-join (+) syntax');
    if (/\bLISTAGG\b/i.test(out)) note('LISTAGG aggregation');
    if (/\bMODEL\b\s+\bCLAUSE\b/i.test(out)) note('MODEL clause');

    // Scalar / pseudocolumn rewrites (applied everywhere).
    out = out
      .replace(/\bNVL\s*\(/gi, 'IFNULL(')
      .replace(/\bSYSTIMESTAMP\b/gi, 'CURRENT_TIMESTAMP')
      .replace(/\bSYSDATE\b/gi, "datetime('now')")
      .replace(/\bADD_MONTHS\s*\(\s*([^,()]+?)\s*,\s*(-?\d+)\s*\)/gi,
        "datetime($1, '+' || $2 || ' months')")
      .replace(/\bTO_DATE\s*\(\s*('(?:[^']|'')*')\s*,\s*('(?:[^']|'')*')\s*\)/gi, 'date($1)');

    // DECODE(expr, a1, r1, a2, r2, ..., default) -> CASE expr WHEN a1 THEN r1 ...
    out = out.replace(/\bDECODE\s*\(/gi, function (m) { return '\u0000DECODE\u0000('; });
    if (out.indexOf('\u0000DECODE\u0000') >= 0) {
      var guard = 0;
      while (guard++ < 20) {
        var start = out.indexOf('\u0000DECODE\u0000(');
        if (start < 0) break;
        var open = start + '\u0000DECODE\u0000('.length - 1;
        var depth = 0, k = open, args = [], argStart = open + 1, curArg = '';
        for (; k < out.length; k++) {
          var ch = out[k];
          if (ch === '(') { depth++; if (depth > 1) curArg += ch; continue; }
          if (ch === ')') {
            depth--;
            if (depth === 0) { args.push(curArg); break; }
            curArg += ch;
            continue;
          }
          if (ch === ',' && depth === 1) { args.push(curArg); curArg = ''; continue; }
          if (ch === "'" || ch === '"' || ch === '`') {
            var q = k + 1;
            while (q < out.length) { if (out[q] === ch && out[q + 1] !== ch) break; q++; }
            curArg += out.slice(k, Math.min(q + 1, out.length));
            k = q;
            continue;
          }
          curArg += ch;
        }
        if (args.length >= 3) {
          var expr = args[0].trim();
          var caseSql = 'CASE ' + expr + ' ';
          for (var a = 1; a + 1 < args.length; a += 2) {
            caseSql += 'WHEN ' + args[a].trim() + ' THEN ' + args[a + 1].trim() + ' ';
          }
          if (args.length % 2 === 0) caseSql += 'ELSE ' + args[args.length - 1].trim() + ' ';
          caseSql += 'END';
          out = out.slice(0, start) + caseSql + out.slice(k + 1);
        } else {
          out = out.slice(0, start) + 'DECODE' + out.slice(start + '\u0000DECODE\u0000'.length);
        }
      }
      out = out.replace(/\u0000DECODE\u0000/g, 'DECODE');
    }

    // ROWNUM as a select-list pseudocollumn -> window row number.
    out = out.replace(/\bROWNUM\b(?!\s*(<=?|=|>=?))/gi, 'ROW_NUMBER() OVER ()');

    // WHERE ROWNUM <= n (standalone condition) -> LIMIT n.
    var limitMatch = /\bWHERE\s+ROWNUM\s*(<=?|=)\s*(\d+)/i.exec(out);
    if (limitMatch && !/\bLIMIT\b/i.test(out)) {
      var op = limitMatch[1];
      var num = parseInt(limitMatch[2], 10);
      var limit = op === '<' ? Math.max(0, num - 1) : num;
      var whereEnd = /\bWHERE\s+ROWNUM\s*(<=?|=)\s*(\d+)\s*(AND\b|OR\b|ORDER\b|GROUP\b|HAVING\b|;|\)|$)/i;
      if (whereEnd.test(out)) {
        // ROWNUM is the only (or first) predicate; drop it and keep the rest.
        out = out.replace(/\bWHERE\s+ROWNUM\s*(<=?|=)\s*(\d+)\s*(AND\b|ORDER\b|GROUP\b|HAVING\b|;|\)|$)/i,
          function (m, _op, _n, rest) {
            var head = rest === 'AND' ? 'WHERE ' : (rest === ';' || rest === ')' || rest === '' ? '' : '');
            return head;
          });
        out = out.replace(/\s+;?\s*$/, '');
        out += ' LIMIT ' + limit;
      }
    }

    // FROM DUAL -> nothing (SQLite allows SELECT without FROM).
    out = out.replace(/\s+FROM\s+DUAL\b/gi, '');
    out = out.replace(/^\s*FROM\s+DUAL\b/gi, '');

    // FETCH FIRST n ROWS ONLY -> LIMIT n.
    out = out.replace(/\bFETCH\s+FIRST\s+(\d+)\s+ROWS?\s+ONLY\b/gi, 'LIMIT $1');

    // Oracle set operator.
    out = out.replace(/(^|\s)MINUS(\s|$)/gi, function (m, a, b) { return a + 'EXCEPT' + b; });

    if (unsupported.length) {
      var err = new Error('Oracle SQL: ' + unsupported.join('; ') +
        ' need PL/SQL or Oracle-only features that the in-browser SQLite engine does not provide.');
      err.oracleUnsupported = unsupported;
      throw err;
    }
    return out;
  }

  /* ---------------- run ---------------- */
  function run(sqlText, opts) {
    opts = opts || {};
    var dialect = opts.dialect || 'sqlite';
    var out = function (text) { (opts.onOutput || function () {})(text); };
    return ensure().then(function (database) {
      var stmts = splitStatements(sqlText);
      if (!stmts.length) { out('(no statements)\n'); return; }
      var executed = 0;
      stmts.forEach(function (stmt) {
        var sql = stmt;
        if (dialect === 'oracle') sql = oracleToSqlite(sql);
        if (!sql.trim()) return;
        var res;
        try {
          res = database.exec(sql);
        } catch (e) {
          throw new Error('SQL error: ' + (e && e.message ? e.message : String(e)) + '\n  in statement: ' + sql.split('\n')[0].slice(0, 160));
        }
        executed++;
        if (res && res.length) {
          res.forEach(function (set) {
            if (set.columns && set.columns.length) {
              out(formatTable(set.columns, set.values || []));
            }
          });
        } else {
          out('OK\n');
        }
      });
    });
  }

  window.CS_SQL_ENGINE = {
    SQLJS_VERSION: SQLJS_VERSION,
    ensure: ensure,
    reset: reset,
    run: run,
    splitStatements: splitStatements,
    formatTable: formatTable,
    oracleToSqlite: oracleToSqlite
  };
})();