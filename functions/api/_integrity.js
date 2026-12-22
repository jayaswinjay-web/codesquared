/* Plagiarism similarity helpers for submitted source code.
 * Token-shingle Jaccard similarity after stripping comments and whitespace.
 * This flags copied or near-identical code for human review; it is not proof
 * of misconduct. */
export function normalizeSource(code) {
  return String(code || '')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/"""(?:.|\n)*?"""/g, '""')
    .replace(/'''(?:.|\n)*?'''/g, "''")
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/#[^\n]*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function tokenizeSource(code) {
  const norm = normalizeSource(code);
  return norm.match(/[a-z_][a-z0-9_]*|\d+|==|!=|<=|>=|&&|\|\||[^\s]/g) || [];
}

export function tokenShingles(code, k = 5) {
  const tokens = tokenizeSource(code);
  const out = new Set();
  if (tokens.length < k) {
    tokens.forEach((t) => out.add(t));
    return { tokens: tokens.length, shingles: out };
  }
  for (let i = 0; i <= tokens.length - k; i += 1) out.add(tokens.slice(i, i + k).join(' '));
  return { tokens: tokens.length, shingles: out };
}

export function jaccard(setA, setB) {
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  const [small, large] = setA.size <= setB.size ? [setA, setB] : [setB, setA];
  for (const item of small) if (large.has(item)) inter += 1;
  return inter / (setA.size + setB.size - inter);
}

export function sourceSimilarity(codeA, codeB) {
  const a = tokenShingles(codeA);
  const b = tokenShingles(codeB);
  if (a.tokens < 12 || b.tokens < 12) return 0;
  return Math.round(jaccard(a.shingles, b.shingles) * 100) / 100;
}

/* entries: [{ userId, username, problemId, code }] */
export function findSimilarPairs(entries, opts = {}) {
  const threshold = opts.threshold == null ? 0.82 : opts.threshold;
  const maxPairs = opts.maxPairs || 100;
  const byProblem = new Map();
  for (const entry of entries || []) {
    if (!entry || !entry.problemId || !entry.code) continue;
    if (!byProblem.has(entry.problemId)) byProblem.set(entry.problemId, []);
    byProblem.get(entry.problemId).push(entry);
  }
  const pairs = [];
  for (const [problemId, list] of byProblem.entries()) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        if (list[i].userId === list[j].userId) continue;
        const sim = sourceSimilarity(list[i].code, list[j].code);
        if (sim >= threshold) {
          pairs.push({
            problemId,
            similarity: sim,
            a: { userId: list[i].userId, username: list[i].username || '' },
            b: { userId: list[j].userId, username: list[j].username || '' }
          });
        }
      }
    }
  }
  pairs.sort((x, y) => y.similarity - x.similarity || x.problemId.localeCompare(y.problemId));
  return pairs.slice(0, maxPairs);
}
