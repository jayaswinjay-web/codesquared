/*
 * JTS GO — small interpreter that runs in the browser (no download).
 *
 * A JavaScript implementation of the JTS GO syntax used by the playground
 * examples (the same syntax as https://jts-playground.pages.dev/):
 *
 *   say("Hello")                 print a line
 *   name = ask("Name? ")         read one line (waits for terminal input)
 *   bring math                   load a library scroll (math, strings, lists, io)
 *   for i of 1 to 6 ... end      counted loop (upper bound exclusive)
 *   for x of xs ... end          iterate list / dict keys / string
 *   while cond ... end
 *   if cond ... elif ... else ... end
 *   func f(a, b) ... return ... end
 *   class Dog extends Animal ... func init(self, name) ... end ... end
 *   try ... catch e ... finally ... end     throw "msg"
 *   nums.sort()  nums.append(9)  len(nums)  str(x)  type(x)  range(1, 6)
 *   [x * x for x of range(1, 6)] tensor([1.0, 2.0]) sigmoid(x) relu(x) mse(a, b)
 *
 * Method: transpile line-by-line to JavaScript (block keywords drive a stack,
 * expressions are rewritten only outside string literals) and run the result
 * with helper functions injected. `ask()` is awaited, so a program pauses
 * until a line is typed in the terminal — in every position: top level,
 * functions, methods, constructors (via an async `__new` factory), loops,
 * conditions, and comprehensions. User functions are async for the same
 * reason. Dependency-free.
 */
(function (global) {
  'use strict';

  /* ---------- library scrolls (loaded with `bring <name>`) ---------- */

  var SCROLLS = {
    math: [
      'func clamp(x, lo, hi)',
      '    if x < lo',
      '        return lo',
      '    end',
      '    if x > hi',
      '        return hi',
      '    end',
      '    return x',
      'end',
      'func sum_all(xs)',
      '    total = 0',
      '    for x of xs',
      '        total = total + x',
      '    end',
      '    return total',
      'end',
      'func average(xs)',
      '    if len(xs) == 0',
      '        return 0',
      '    end',
      '    return sum_all(xs) / len(xs)',
      'end',
      'func min_of(xs)',
      '    m = xs[0]',
      '    for x of xs',
      '        if x < m',
      '            m = x',
      '        end',
      '    end',
      '    return m',
      'end',
      'func max_of(xs)',
      '    m = xs[0]',
      '    for x of xs',
      '        if x > m',
      '            m = x',
      '        end',
      '    end',
      '    return m',
      'end'
    ].join('\n'),
    strings: [
      'func reverse_str(s)',
      '    out = ""',
      '    for i of 1 to len(s) + 1',
      '        out = out + s[len(s) - i]',
      '    end',
      '    return out',
      'end',
      'func shout(s)',
      '    return s.toUpperCase()',
      'end',
      'func repeat_str(s, n)',
      '    out = ""',
      '    for i of 1 to n + 1',
      '        out = out + s',
      '    end',
      '    return out',
      'end'
    ].join('\n'),
    lists: [
      'func doubled(xs)',
      '    return [x * 2 for x of xs]',
      'end',
      'func evens(xs)',
      '    out = []',
      '    for x of xs',
      '        if x % 2 == 0',
      '            out.append(x)',
      '        end',
      '    end',
      '    return out',
      'end',
      'func contains(xs, v)',
      '    for x of xs',
      '        if x == v',
      '            return true',
      '        end',
      '    end',
      '    return false',
      'end'
    ].join('\n'),
    io: [
      'func ask_int(prompt)',
      '    while true',
      '        answer = ask(prompt)',
      '        try',
      '            return int(answer)',
      '        catch e',
      '            say("Please enter a whole number.")',
      '        end',
      '    end',
      'end',
      'func ask_number(prompt)',
      '    while true',
      '        answer = ask(prompt)',
      '        try',
      '            return float(answer)',
      '        catch e',
      '            say("Please enter a number.")',
      '        end',
      '    end',
      'end'
    ].join('\n')
  };

  /* ---------- runtime helpers ---------- */

  function isTensor(v) { return v !== null && typeof v === 'object' && v.__jtsTensor === true; }

  function formatValue(v) {
    if (v === undefined || v === null) return 'None';
    if (isTensor(v)) return '[' + v.data.map(formatValue).join(', ') + ']';
    if (Array.isArray(v)) return '[' + v.map(formatValue).join(', ') + ']';
    if (typeof v === 'object') {
      const parts = Object.keys(v).map(k => JSON.stringify(k) + ': ' + formatValue(v[k]));
      return '{' + parts.join(', ') + '}';
    }
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    return String(v);
  }

  function typeName(v) {
    if (Array.isArray(v) || isTensor(v)) return 'list';
    if (v === null || v === undefined) return 'none';
    if (typeof v === 'object') return 'dict';
    return typeof v; // number | string | boolean | function
  }

  function iterOf(v) {
    if (Array.isArray(v)) return v;
    if (isTensor(v)) return v.data;
    if (typeof v === 'string') return Array.from(v);
    if (v !== null && typeof v === 'object') return Object.keys(v);
    throw new Error('for: value is not iterable (' + typeName(v) + ')');
  }

  function compare(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return String(a).localeCompare(String(b));
  }

  function makeRuntime(io) {
    const print = io.print; // (text) => void
    const readLineAsync = io.readLineAsync
      ? io.readLineAsync
      : async function () { return io.readLine ? io.readLine() : null; };
    const readLineSync = io.readLineSync
      ? io.readLineSync
      : function () { return io.readLine ? io.readLine() : null; };

    async function ask(promptText) {
      if (promptText !== undefined && promptText !== null) print(formatValue(promptText));
      const line = await readLineAsync();
      if (line === null || line === undefined) return '';
      print(line + '\n'); // echo, like a terminal
      return line;
    }
    function askSync(promptText) {
      if (promptText !== undefined && promptText !== null) print(formatValue(promptText));
      const line = readLineSync();
      if (line === null || line === undefined) return '';
      print(line + '\n');
      return line;
    }
    function say() {
      print(Array.prototype.slice.call(arguments).map(formatValue).join(' ') + '\n');
    }
    function len(v) {
      if (v === null || v === undefined) return 0;
      if (isTensor(v)) return v.data.length;
      if (typeof v === 'object') return Object.keys(v).length;
      return v.length;
    }
    function tensor(arr) { return { __jtsTensor: true, data: Array.prototype.slice.call(arr || []) }; }
    function toInt(v) {
      const n = parseInt(String(v).trim(), 10);
      if (isNaN(n)) throw new Error('int: not a whole number: ' + formatValue(v));
      return n;
    }
    function toFloat(v) {
      const n = parseFloat(String(v).trim());
      if (isNaN(n)) throw new Error('float: not a number: ' + formatValue(v));
      return n;
    }

    return {
      say: say, __say: say, print: say,
      ask: ask, __ask: ask, __askSync: askSync,
      str: formatValue, __str: formatValue,
      len: len, __len: len,
      type: typeName, __type: typeName,
      int: toInt, float: toFloat,
      range: function (a, b) {
        const out = [];
        if (b === undefined) { for (let i = 0; i < a; i++) out.push(i); }
        else { for (let i = a; i < b; i++) out.push(i); }
        return out;
      },
      tensor: tensor, __tensor: tensor,
      sigmoid: function (x) { return 1 / (1 + Math.exp(-x)); },
      relu: function (x) { return x > 0 ? x : 0; },
      mse: function (pred, actual) {
        const p = iterOf(pred), a = iterOf(actual);
        if (!p.length) return 0;
        let s = 0;
        for (let i = 0; i < p.length; i++) { const d = p[i] - a[i]; s += d * d; }
        return s / p.length;
      },
      __iter: iterOf,
      __cmp: compare,
      __mapAsync: async function (iterable, fn) {
        const out = [];
        for (const v of iterable) out.push(await fn(v));
        return out;
      }
    };
  }

  /* ---------- transpiler ---------- */

  // Apply fn only to the parts of a line that are outside string literals.
  function mapOutsideStrings(line, fn) {
    let out = '', buf = '', quote = null, i = 0;
    function flush() { if (buf) { out += fn(buf); buf = ''; } }
    while (i < line.length) {
      const ch = line[i];
      if (quote) {
        out += ch;
        if (ch === '\\' && i + 1 < line.length) { out += line[i + 1]; i += 2; continue; }
        if (ch === quote) quote = null;
        i++;
      } else if (ch === '"' || ch === "'") {
        flush(); quote = ch; out += ch; i++;
      } else { buf += ch; i++; }
    }
    flush();
    return out;
  }

  function stripComment(line) {
    let quote = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quote) {
        if (ch === '\\') i++;
        else if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '#') return line.slice(0, i);
    }
    return line;
  }

  // `bring <name>` lines are replaced by the scroll's source before parsing.
  function expandScrolls(lines) {
    const out = [];
    for (const raw of lines) {
      const m = raw.trim().match(/^bring\s+([A-Za-z_]\w*)$/);
      if (m) {
        if (!Object.prototype.hasOwnProperty.call(SCROLLS, m[1])) {
          throw new Error('bring: unknown scroll "' + m[1] + '" (available: ' + Object.keys(SCROLLS).join(', ') + ')');
        }
        out.push(SCROLLS[m[1]]);
      } else {
        out.push(raw);
      }
    }
    return out.join('\n').split('\n');
  }

  function transpile(source) {
    let lines = String(source).replace(/\r\n?/g, '\n').split('\n').map(stripComment);
    lines = expandScrolls(lines);

    // Pass 1: top-level assignments, function names, method names.
    const globalVars = new Set();
    const globalNames = new Set(); // functions + classes (never `let`-declared)
    const funcNames = new Set();
    const methodNames = new Set();
    const classNames = new Set();
    {
      const stack = [];
      for (const raw of lines) {
        const t = raw.trim();
        if (!t) continue;
        let m;
        if ((m = t.match(/^class\s+([A-Za-z_]\w*)/))) {
          if (!stack.length) globalNames.add(m[1]);
          classNames.add(m[1]);
          stack.push('class');
        } else if ((m = t.match(/^func\s+([A-Za-z_]\w*)\s*\(/))) {
          if (stack[stack.length - 1] === 'class') {
            if (m[1] !== 'init') methodNames.add(m[1]);
            stack.push('method');
          } else {
            if (!stack.length) globalNames.add(m[1]);
            funcNames.add(m[1]);
            stack.push('func');
          }
        } else if (/^(for|while|if|try)\b/.test(t)) {
          stack.push('block');
        } else if (/^(catch|finally)\b/.test(t)) {
          // same block continues
        } else if (/^end$/.test(t)) {
          stack.pop();
        } else if (!stack.length) {
          const am = t.match(/^([A-Za-z_]\w*)\s*=(?!=)/);
          if (am) globalVars.add(am[1]);
        }
      }
    }

    const funcCallRes = Array.from(funcNames).map(name =>
      new RegExp('(?<![\\w.$])' + name + '\\s*\\(', 'g'));
    const methodCallRes = Array.from(methodNames).map(name =>
      new RegExp('([A-Za-z_][\\w.]*)\\.' + name + '\\s*\\(', 'g'));
    const newCallRes = Array.from(classNames).map(name =>
      new RegExp('\\bnew\\s+(' + name + ')\\s*\\(', 'g'));

    function transformExpr(expr, inClassMethod, inConstructor) {
      const rewritten = mapOutsideStrings(expr, function (seg) {
        let s = seg;
        s = s.replace(/\.append\s*\(/g, '.push(');
        s = s.replace(/\.sort\s*\(\s*\)/g, '.sort(__cmp)');
        s = s.replace(/\blen\s*\(/g, '__len(');
        s = s.replace(/\bstr\s*\(/g, '__str(');
        s = s.replace(/\btype\s*\(/g, '__type(');
        s = s.replace(/\bsay\s*\(/g, '__say(');
        s = s.replace(/\bask\s*\(/g, 'await __ask(');
        s = s.replace(/\btensor\s*\(/g, '__tensor(');
        s = s.replace(/\band\b/g, '&&');
        s = s.replace(/\bor\b/g, '||');
        s = s.replace(/\bnot\b/g, '!');
        if (inClassMethod) s = s.replace(/\bself\b/g, 'this');
        for (const re of newCallRes) {
          re.lastIndex = 0;
          s = s.replace(re, function (_, cls) { return 'await ' + cls + '.__new('; });
        }
        for (const re of funcCallRes) {
          re.lastIndex = 0;
          s = s.replace(re, function (match) { return 'await ' + match; });
        }
        for (const re of methodCallRes) {
          re.lastIndex = 0;
          s = s.replace(re, function (_, obj) { return 'await ' + obj + '.' + _.slice(obj.length + 1); });
        }
        return s;
      });
      // list comprehension: [expr for VAR of iterable]
      return rewritten.replace(/\[([^\[\]\n]+?)\s+for\s+([A-Za-z_]\w*)\s+of\s+([^\[\]\n]+?)\]/g,
        function (_, e, v, it) {
          const expr = e.trim();
          if (expr.indexOf('await') >= 0) {
            return 'await __mapAsync(__iter(' + it.trim() + '), async ' + v + ' => ' + expr + ')';
          }
          return '__iter(' + it.trim() + ').map(' + v + ' => ' + expr + ')';
        });
    }

    // Pass 2: emit JavaScript.
    const stack = [];       // {kind: 'class'|'func'|'method'|'if'|'for'|'while'|'try'|'catch'|'finally', ctor?}
    const frames = [];      // function frames: {params:Set, declared:Set}
    const out = [];

    function inMethod() { return stack.some(s => s.kind === 'method'); }
    function inConstructor() {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].kind === 'func') return false;
        if (stack[i].kind === 'method') return !!stack[i].ctor;
      }
      return false;
    }
    function xform(expr) { return transformExpr(expr, inMethod(), inConstructor()); }
    function innermostFrame() { return frames.length ? frames[frames.length - 1] : null; }

    for (let n = 0; n < lines.length; n++) {
      const raw = lines[n];
      const t = raw.trim();
      if (!t) { out.push(''); continue; }
      const indent = raw.slice(0, raw.length - raw.trimStart().length);
      let m;

      if ((m = t.match(/^class\s+([A-Za-z_]\w*)(?:\s+extends\s+([A-Za-z_][\w.]*))?$/))) {
        out.push(indent + 'class ' + m[1] + (m[2] ? ' extends ' + m[2] : '') + ' {');
        stack.push({ kind: 'class' });
        continue;
      }
      if ((m = t.match(/^func\s+([A-Za-z_]\w*)\s*\(([^)]*)\)$/))) {
        const params = m[2].split(',').map(s => s.trim()).filter(Boolean);
        const inClass = stack.length && stack[stack.length - 1].kind === 'class';
        const rest = params.filter(p => p !== 'self');
        if (inClass) {
          if (m[1] === 'init') out.push(indent + 'async __init(' + rest.join(', ') + ') {');
          else out.push(indent + 'async ' + m[1] + '(' + rest.join(', ') + ') {');
          stack.push({ kind: 'method', ctor: m[1] === 'init' });
        } else {
          out.push(indent + 'async function ' + m[1] + '(' + params.join(', ') + ') {');
          stack.push({ kind: 'func' });
        }
        frames.push({ params: new Set(inClass ? rest : params), declared: new Set() });
        continue;
      }
      if ((m = t.match(/^for\s+([A-Za-z_]\w*)\s+of\s+(.+?)\s+to\s+(.+)$/))) {
        out.push(indent + 'for (let ' + m[1] + ' = (' + xform(m[2]) + '); ' +
          m[1] + ' < (' + xform(m[3]) + '); ' + m[1] + '++) {');
        stack.push({ kind: 'for' });
        continue;
      }
      if ((m = t.match(/^for\s+([A-Za-z_]\w*)\s+of\s+(.+)$/))) {
        out.push(indent + 'for (let ' + m[1] + ' of __iter(' + xform(m[2]) + ')) {');
        stack.push({ kind: 'for' });
        continue;
      }
      if ((m = t.match(/^while\s+(.+)$/))) {
        out.push(indent + 'while (' + xform(m[1]) + ') {');
        stack.push({ kind: 'while' });
        continue;
      }
      if ((m = t.match(/^if\s+(.+)$/))) {
        out.push(indent + 'if (' + xform(m[1]) + ') {');
        stack.push({ kind: 'if' });
        continue;
      }
      if ((m = t.match(/^elif\s+(.+)$/))) {
        out.push(indent + '} else if (' + xform(m[1]) + ') {');
        continue;
      }
      if (/^else$/.test(t)) { out.push(indent + '} else {'); continue; }
      if (/^try$/.test(t)) {
        out.push(indent + 'try {');
        stack.push({ kind: 'try' });
        continue;
      }
      if ((m = t.match(/^catch(?:\s+([A-Za-z_]\w*))?$/))) {
        out.push(indent + '} catch' + (m[1] ? ' (' + m[1] + ')' : ' (e)') + ' {');
        if (stack.length) stack[stack.length - 1].kind = 'catch';
        continue;
      }
      if (/^finally$/.test(t)) {
        out.push(indent + '} finally {');
        if (stack.length) stack[stack.length - 1].kind = 'finally';
        continue;
      }
      if (/^end$/.test(t)) {
        if (!stack.length) throw new Error('line ' + (n + 1) + ': "end" without a matching block');
        const popped = stack.pop();
        if (popped.kind === 'func' || popped.kind === 'method') frames.pop();
        if (popped.kind === 'class') {
          out.push(indent + 'static async __new(...args) {');
          out.push(indent + '    const o = Object.create(this.prototype);');
          out.push(indent + '    if (o.__init) await o.__init(...args);');
          out.push(indent + '    return o;');
          out.push(indent + '}');
        }
        out.push(indent + '}');
        continue;
      }

      // Plain statement. Inside a function, first assignment to a new local
      // becomes `let name = ...`; top-level names stay plain assignments
      // (they are predeclared below).
      let stmt = t;
      const am = stmt.match(/^([A-Za-z_]\w*)\s*=(?!=)/);
      const frame = innermostFrame();
      if (am && frame && !globalVars.has(am[1]) && !globalNames.has(am[1]) &&
          !frame.params.has(am[1]) && !frame.declared.has(am[1]) &&
          !frames.some(f => f.declared.has(am[1]))) {
        frame.declared.add(am[1]);
        stmt = 'let ' + stmt;
      }
      out.push(indent + xform(stmt));
    }
    if (stack.length) throw new Error('missing "end" for block: ' + stack.map(s => s.kind).join(', '));

    const prelude = Array.from(globalVars)
      .filter(name => !globalNames.has(name))
      .map(name => 'let ' + name + ';').join('\n');
    return { code: (prelude ? prelude + '\n' : '') + out.join('\n') };
  }

  /* ---------- runner ---------- */

  async function run(source, io) {
    const runtime = makeRuntime(io);
    const code = transpile(source).code;
    const names = Object.keys(runtime);
    const fn = new Function(names.join(','), '"use strict";\nreturn (async () => {\n' + code + '\n})();');
    await fn.apply(null, names.map(k => runtime[k]));
  }

  const api = { run: run, transpile: transpile, formatValue: formatValue, SCROLLS: SCROLLS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JTSLang = api;
})(typeof window !== 'undefined' ? window : globalThis);
