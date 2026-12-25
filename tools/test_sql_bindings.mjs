/* Static guard against D1 "Wrong number of parameter bindings for SQL query".
 *
 * Parses every Pages Function source file and checks each literal
 * .prepare(...).bind(...) call: the number of `?` placeholders outside SQL
 * string literals must match the number of bound arguments. Queries with
 * interpolation or spread args are skipped (those are covered by runtime tests).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'functions');

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p));
    else if (p.endsWith('.js')) out.push(p);
  }
  return out;
}

function skipWs(s, i) {
  while (i < s.length && /\s/.test(s[i])) i += 1;
  return i;
}

function parseArgs(s, openIdx) {
  let i = openIdx + 1;
  let depth = 0;
  let argStart = i;
  const args = [];

  function skipStr(start) {
    let k = start + 1;
    const q = s[start];
    while (k < s.length) {
      if (s[k] === '\\') { k += 2; continue; }
      if (s[k] === q) return k + 1;
      k += 1;
    }
    return k;
  }
  function skipTpl(start) {
    let k = start + 1;
    while (k < s.length) {
      if (s[k] === '\\') { k += 2; continue; }
      if (s[k] === '`') return k + 1;
      if (s[k] === '$' && s[k + 1] === '{') {
        k += 2;
        let d = 1;
        while (k < s.length && d > 0) {
          if (s[k] === '`') { k = skipTpl(k); continue; }
          if (s[k] === "'" || s[k] === '"') { k = skipStr(k); continue; }
          if (s[k] === '{') d += 1;
          else if (s[k] === '}') d -= 1;
          k += 1;
        }
        continue;
      }
      k += 1;
    }
    return k;
  }
  function skipLine(start) {
    let k = start;
    while (k < s.length && s[k] !== '\n') k += 1;
    return k;
  }
  function skipBlock(start) {
    let k = start + 2;
    while (k < s.length && !(s[k] === '*' && s[k + 1] === '/')) k += 1;
    return k + 2;
  }

  while (i < s.length) {
    const c = s[i];
    if (c === "'" || c === '"') { i = skipStr(i); continue; }
    if (c === '`') { i = skipTpl(i); continue; }
    if (c === '/' && s[i + 1] === '/') { i = skipLine(i); continue; }
    if (c === '/' && s[i + 1] === '*') { i = skipBlock(i); continue; }
    if (c === '(' || c === '[' || c === '{') { depth += 1; i += 1; continue; }
    if (c === ')' || c === ']' || c === '}') {
      if (c === ')' && depth === 0) {
        const arg = s.slice(argStart, i).trim();
        if (arg) args.push(arg);
        return { args, end: i + 1 };
      }
      depth -= 1;
      i += 1;
      continue;
    }
    if (c === ',' && depth === 0) {
      args.push(s.slice(argStart, i).trim());
      argStart = i + 1;
      i += 1;
      continue;
    }
    i += 1;
  }
  return { args, end: i };
}

function unescapeLiteral(lit) {
  const body = lit.slice(1, -1);
  let out = '';
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i];
    if (c === '\\' && i + 1 < body.length) {
      const n = body[i + 1];
      out += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'r' ? '\r' : n;
      i += 1;
    } else out += c;
  }
  return out;
}

function countPlaceholders(sql) {
  let count = 0;
  let inString = false;
  let inIdent = false;
  for (let i = 0; i < sql.length; i += 1) {
    const c = sql[i];
    if (inString) {
      if (c === '\\') { i += 1; continue; }
      if (c === "'") inString = false;
      continue;
    }
    if (inIdent) {
      if (c === '`') inIdent = false;
      continue;
    }
    if (c === "'") { inString = true; continue; }
    if (c === '`') { inIdent = true; continue; }
    if (c === '?') count += 1;
  }
  return count;
}

const needle = '.prepare(';
let checked = 0;
const mismatches = [];
for (const file of walk(root)) {
  const src = fs.readFileSync(file, 'utf8');
  let pos = 0;
  while ((pos = src.indexOf(needle, pos)) !== -1) {
    const p = parseArgs(src, pos + needle.length - 1);
    if (!p.args.length || !/^[`'\"]/.test(p.args[0])) { pos = p.end; continue; }
    const j = skipWs(src, p.end);
    if (src.slice(j, j + 5) !== '.bind') { pos = p.end; continue; }
    const b = parseArgs(src, src.indexOf('(', j));
    const sql = unescapeLiteral(p.args[0]);
    if (/\$\{/.test(sql) || b.args.some((a) => a.startsWith('...'))) { pos = p.end; continue; }
    const expected = countPlaceholders(sql);
    checked += 1;
    if (expected !== b.args.length) {
      const line = src.slice(0, pos).split('\n').length;
      mismatches.push(`${path.relative(root, file)}:${line} placeholders=${expected} bindArgs=${b.args.length}`);
    }
    pos = p.end;
  }
}

assert.deepEqual(mismatches, [], `SQL parameter binding mismatches:\n${mismatches.join('\n')}`);
console.log(`SQL binding checks passed (${checked} literal queries checked)`);
