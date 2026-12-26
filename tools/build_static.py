#!/usr/bin/env python3
"""Prerender Practice + one static page per problem from data/problems.json.

Usage:
  python tools/build_static.py          # write files
  python tools/build_static.py --check  # fail if generated files are stale

Also rebuilds sitemap.xml (public, guest-accessible base routes only),
playground-site/sitemap.xml and one crawlable editor page per language at
playground-site/editor/<key>/index.html.
"""
import json, os, sys, html, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHECK = '--check' in sys.argv

with open(os.path.join(ROOT, 'data', 'problems.json'), encoding='utf-8') as f:
    PROBLEMS = json.load(f)
with open(os.path.join(ROOT, 'data', 'languages.json'), encoding='utf-8') as f:
    LANGS = json.load(f)
with open(os.path.join(ROOT, 'data', 'sheets.json'), encoding='utf-8') as f:
    SHEETS = json.load(f)
with open(os.path.join(ROOT, 'data', 'editorials.json'), encoding='utf-8') as f:
    EDITORIALS = json.load(f)

SHEET_BY_PROBLEM = {}
for _sheet in SHEETS:
    for _pid in (_sheet.get('problems') or []):
        SHEET_BY_PROBLEM.setdefault(_pid, []).append(_sheet['id'])

LANG_KEYS = [l['key'] for l in LANGS]
LABELS = {
    'python': 'Python', 'javascript': 'Node.js', 'c': 'C', 'cpp': 'C++',
    'java': 'Java', 'csharp': 'C#', 'node': 'Node.js', 'react': 'React', 'jts': 'JTS GO'
}
PLAYGROUND_LANG = {'javascript': 'node'}
ALL_LANG_SENTENCE = ('%d languages, frameworks and runtimes (including Python, C, C++, Java, C#, '
                     'Node.js, React, Go, and CODE SQUARED\'s own JTS GO teaching language)' % len(LANGS))
FONT_LINK = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n'
             '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
             '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">')
FOOTER = ('<footer class="footer"><div class="footer-inner"><span>CODE SQUARED</span>'
          '<span class="small"><a class="link" href="/practice">Practice</a> · '
          '<a class="link" href="/learn">Learn</a> · <a class="link" href="/compete">Compete</a> · '
          '<a class="link" href="/pricing">Pricing</a> · <a class="link" href="/about">About</a> · '
          '<a class="link" href="/privacy">Privacy</a> · <a class="link" href="/terms">Terms</a> · '
          '<a class="link" href="/contact">Contact</a></span></div></footer>')


def esc(s):
    return html.escape(str(s if s is not None else ''), quote=True)


def rich_inline(text):
    """Escape text, then render `backticked` spans as inline code elements."""
    return re.sub(r'`([^`\n]+)`', lambda m: '<code class="inline">' + m.group(1) + '</code>', esc(text))


def playground_lang(lang):
    return PLAYGROUND_LANG.get(lang, lang)


def plain_statement(text, limit=150):
    s = re.sub(r'\s+', ' ', str(text or '').replace('`', '')).strip()
    if len(s) > limit:
        s = s[:limit - 1].rstrip() + '…'
    return s


def write(path, content):
    path = os.path.join(ROOT, path)
    if CHECK:
        if not os.path.exists(path):
            raise SystemExit('STALE (missing): ' + os.path.relpath(path, ROOT))
        with open(path, encoding='utf-8') as f:
            existing = f.read()
        if existing != content:
            raise SystemExit('STALE: ' + os.path.relpath(path, ROOT) + ' — run tools/build_static.py')
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(content)


# ---------------------------------------------------------------- practice.html
def practice_row(p):
    topics = p.get('topics') or []
    langs = p.get('supportedLanguages') or []
    search = ' '.join([p['title'], ' '.join(topics), p['difficulty'], p['slug']]).lower()
    sheets = ' '.join(SHEET_BY_PROBLEM.get(p['id'], []))
    lang_badges = ', '.join(LABELS.get(l, l) for l in langs)
    return (
        '          <tr data-id="%s" data-difficulty="%s" data-topics="%s" data-langs="%s" data-sheets="%s" data-search="%s">\n'
        '            <td data-status><span class="pill">Open</span></td>\n'
        '            <td><a href="/practice/%s">%s</a><div class="small muted">%s</div></td>\n'
        '            <td><span class="pill %s">%s</span></td>\n'
        '            <td>%s</td>\n'
        '            <td class="muted">%s</td>\n'
        '          </tr>\n'
    ) % (
        esc(p['id']), esc(p['difficulty']), esc(' '.join(topics)), esc(' '.join(langs)),
        esc(sheets), esc(search),
        esc(p['id']), esc(p['title']), esc(p['slug']),
        esc(p['difficulty'].lower()), esc(p['difficulty']),
        ' '.join('<span class="pill">%s</span>' % esc(t) for t in topics),
        esc(lang_badges)
    )


def practice_sheet_card(sheet):
    label = 'Company-style set' if sheet.get('category') == 'company-style' else 'Practice sheet'
    return (
        '        <article class="card" data-sheet-card="%s" data-sheet-name="%s">\n'
        '          <div class="meta" style="margin:0 0 8px"><span class="pill">%s</span><span class="pill">%d problems</span></div>\n'
        '          <h3 style="margin:0 0 8px;font-size:18px">%s</h3>\n'
        '          <p class="small muted" style="margin:0 0 10px;line-height:1.7">%s</p>\n'
        '          <div class="small" data-sheet-progress="%s" style="margin-bottom:10px">0 of %d solved</div>\n'
        '          <div class="btn-row" style="margin:0"><a class="btn small" href="/practice?sheet=%s" aria-label="Open sheet: %s">Open sheet</a></div>\n'
        '        </article>'
    ) % (
        esc(sheet['id']), esc(sheet['name']), label, len(sheet['problems']),
        esc(sheet['name']), esc(sheet['summary']), esc(sheet['id']),
        len(sheet['problems']), esc(sheet['id']), esc(sheet['name'])
    )


def build_practice():
    topics = sorted({t for p in PROBLEMS for t in (p.get('topics') or [])})
    lang_order = ['python', 'javascript', 'c', 'cpp', 'java', 'csharp', 'react', 'jts']
    present = {l for p in PROBLEMS for l in (p.get('supportedLanguages') or [])}
    filter_langs = [l for l in lang_order if l in present]
    rows = ''.join(practice_row(p) for p in PROBLEMS)
    practice_sheets = [s for s in SHEETS if s.get('category') != 'company-style']
    company_sheets = [s for s in SHEETS if s.get('category') == 'company-style']
    sheet_cards = '\n'.join(practice_sheet_card(s) for s in practice_sheets)
    company_cards = '\n'.join(practice_sheet_card(s) for s in company_sheets)
    topic_opts = '\n'.join('        <option value="%s">%s</option>' % (esc(t), esc(t)) for t in topics)
    lang_opts = '\n'.join('        <option value="%s">%s</option>' % (esc(l), esc(LABELS.get(l, l))) for l in filter_langs)
    desc = ('Practice %d programming problems on CODE SQUARED with starter code and server-verified tests. '
            'Run solutions in the browser compiler for %s.' % (len(PROBLEMS), ALL_LANG_SENTENCE))
    practice_view = '''      <h2 id="practiceSheetsTitle" class="practice-panel-title">Practice sheets</h2>
      <p class="small muted" style="margin:0 0 14px;line-height:1.7">Curated sets drawn from the %(n)d problems. Open a sheet to focus on one topic or goal, then filter further in the All problems view; progress is tied to your solved problems.</p>
      <div class="grid grid-3" id="sheetGrid">
%(sheets)s
      </div>''' % {'n': len(PROBLEMS), 'sheets': sheet_cards}
    company_view = '''      <h2 id="companySheetsTitle" class="practice-panel-title">Company-style interview sets</h2>
      <p class="small muted" style="margin:0 0 14px;line-height:1.7">Practice sets grouped by interview style to help you train for a type of coding round. These are practice-style sets curated from the CODE SQUARED problem library, not verified questions from any named company.</p>
      <div class="grid grid-3" id="companySheetGrid">
%(company_sheets)s
      </div>''' % {'company_sheets': company_cards}
    return '''<!doctype html>
<html lang="en" data-section="practice">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Practice - CODE SQUARED</title>
  <meta name="description" content="%(desc)s">
  <meta name="color-scheme" content="dark">
  <meta name="theme-color" content="#1a1d23">
  <meta name="robots" content="noindex,nofollow">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="manifest" href="/manifest.webmanifest">
%(fonts)s
  <link rel="stylesheet" href="/css/site.css">
  <link rel="stylesheet" href="/css/enterprise.css">
  <link rel="stylesheet" href="/css/app-shell.css">
  <link rel="canonical" href="https://codesquared.pages.dev/practice">
  <meta property="og:title" content="Practice - CODE SQUARED">
  <meta property="og:description" content="%(desc)s">
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://codesquared.pages.dev/practice">
  <meta property="og:site_name" content="CODE SQUARED">
  <meta property="og:image" content="https://codesquared.pages.dev/og-image.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="CODE SQUARED - learn, practice, compile">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Practice - CODE SQUARED">
  <meta name="twitter:description" content="%(desc)s">
</head>
<body>
  <div id="site-nav"></div>
  <main class="container">
    <section class="page-hero">
      <h1>Practice</h1>
      <p>Solve problems from the full library and submit solutions for verification in the CODE SQUARED workspace. Accepted verdicts record progress and awards on your learner profile.</p>
    </section>

    <div class="notice" id="practiceNotice">
      Open a problem for its statement, tests and starter code; submitting verifies each test and records accepted progress.
      Python and Node.js are supported on all %(n)d problems, with C, C++ and Java on selected problems.
    </div>

    <section class="section practice-workspace" id="practiceSheets" aria-label="Practice workspace" style="padding-top:8px">
      <div class="practice-tabs" role="tablist" aria-label="Practice views">
        <button type="button" role="tab" id="tabProblems" class="practice-tab active" aria-selected="true" aria-controls="panelProblems" data-ptab="problems">All problems <span class="count">%(n)d</span></button>
        <button type="button" role="tab" id="tabSheets" class="practice-tab" aria-selected="false" aria-controls="panelSheets" data-ptab="sheets" tabindex="-1">Practice sheets <span class="count">%(n_sheets)d</span></button>
        <button type="button" role="tab" id="tabCompany" class="practice-tab" aria-selected="false" aria-controls="panelCompany" data-ptab="company" tabindex="-1">Company-style sets <span class="count">%(n_company)d</span></button>
      </div>

      <div id="panelSheets" class="practice-panel" role="tabpanel" aria-labelledby="tabSheets" hidden>
%(practice_view)s
      </div>

      <div id="panelCompany" class="practice-panel" role="tabpanel" aria-labelledby="tabCompany" hidden>
%(company_view)s
      </div>

      <div id="panelProblems" class="practice-panel" role="tabpanel" aria-labelledby="tabProblems">
        <div id="activeSheetBar" class="notice" hidden>
          <span id="activeSheetText"></span> <a class="link" href="/practice">Clear sheet</a>
        </div>
        <div class="toolbar">
          <input id="q" type="search" placeholder="Search problems by title or topic" aria-label="Search problems">
          <select id="difficulty" aria-label="Filter by difficulty">
            <option value="">All difficulties</option>
            <option>Beginner</option>
            <option>Easy</option>
            <option>Medium</option>
            <option>Hard</option>
            <option>Expert</option>
          </select>
          <select id="topic" aria-label="Filter by topic">
            <option value="">All topics</option>
%(topic_opts)s
          </select>
          <select id="statusFilter" aria-label="Filter by status">
            <option value="">All problems</option>
            <option value="solved">Solved</option>
            <option value="unsolved">Unsolved</option>
            <option value="bookmarked">Bookmarked</option>
          </select>
          <select id="langFilter" aria-label="Filter by language">
            <option value="">All languages</option>
%(lang_opts)s
          </select>
        </div>

        <div class="status" id="count">%(n)d problems</div>
        <div class="table-wrap practice-table-wrap" style="margin-top:12px;">
          <table>
            <caption class="sr-only">Practice problems</caption>
            <thead>
              <tr>
                <th>Status</th>
                <th>Title</th>
                <th>Difficulty</th>
                <th>Topics</th>
                <th>Languages</th>
              </tr>
            </thead>
            <tbody id="rows">
%(rows)s          <tr id="emptyRow" hidden><td colspan="5" class="muted">No problems match these filters.</td></tr>
            </tbody>
          </table>
        </div>
        <div class="practice-pager">
          <span class="small muted" id="pagerStatus" role="status" aria-live="polite"></span>
          <button class="btn small" id="loadMoreBtn" type="button" hidden>Show 30 more</button>
        </div>
        <noscript><p class="small muted" style="margin-top:12px">All %(n)d problems are listed above. Filtering and progress tracking need JavaScript; sign-in is required to open a problem.</p></noscript>
      </div>
    </section>
  </main>
%(footer)s
  <script src="/js/site.js"></script>
  <script src="/js/auth.js"></script>
  <script src="/js/app-shell.js"></script>
  <script src="/js/practice.js"></script>
</body>
</html>
''' % {
        'desc': esc(desc), 'fonts': FONT_LINK, 'topic_opts': topic_opts, 'lang_opts': lang_opts,
        'rows': rows, 'n': len(PROBLEMS), 'n_sheets': len(practice_sheets), 'n_company': len(company_sheets),
        'practice_view': practice_view, 'company_view': company_view, 'footer': FOOTER
    }


# ------------------------------------------------------- practice/<id>.html
def problem_neighbors(p, index, all_problems):
    prev_p = all_problems[index - 1] if index is not None and index > 0 else None
    next_p = all_problems[index + 1] if index is not None and index + 1 < len(all_problems) else None
    my_topics = set(p.get('topics') or [])
    scored = []
    if index is not None:
        for j, q in enumerate(all_problems):
            if q['id'] == p['id']:
                continue
            shared = len(my_topics & set(q.get('topics') or []))
            if shared:
                scored.append((-shared, abs(j - index), j, q))
    scored.sort()
    related = [item[3] for item in scored[:4]]
    return prev_p, next_p, related


def build_problem_page(p, index=None, all_problems=None):
    if all_problems is None:
        all_problems = PROBLEMS
    prev_p, next_p, related = problem_neighbors(p, index, all_problems)
    langs = p.get('supportedLanguages') or ['python']
    first = langs[0]
    lang_options = ''.join(
        '<option value="%s"%s>%s</option>' % (esc(l), ' selected' if l == first else '', esc(LABELS.get(l, l)))
        for l in langs
    )
    starter = (p.get('starterCode') or {}).get(first) or (p.get('starterCode') or {}).get('python') or ''
    examples = ''.join(
        '<div style="margin-bottom:12px"><div class="small muted">Example %d</div><pre class="code">Input:\n%s\n\nOutput:\n%s</pre></div>'
        % (i + 1, esc(ex.get('input') or '(none)'), esc(ex.get('output') or ''))
        for i, ex in enumerate(p.get('examples') or [])
    )
    tests = ''.join(
        '<div style="margin-bottom:10px"><div class="small muted">Test %d</div><pre class="code">Input:\n%s\nExpected output:\n%s</pre></div>'
        % (i + 1, esc(t.get('input') or '(none)'), esc(t.get('output') or ''))
        for i, t in enumerate((p.get('tests') or [])[:3])
    ) or '<p class="small muted">No tests configured.</p>'
    constraints = ''.join('<li>%s</li>' % rich_inline(c) for c in (p.get('constraints') or []))
    topics = ''.join('<span class="pill">%s</span>' % esc(t) for t in (p.get('topics') or []))
    top_nav_links = []
    if prev_p:
        top_nav_links.append('<a class="link" href="/practice/%s" aria-label="Previous problem: %s">← Previous</a>' % (esc(prev_p['id']), esc(prev_p['title'])))
    if next_p:
        top_nav_links.append('<a class="link" href="/practice/%s" aria-label="Next problem: %s">Next →</a>' % (esc(next_p['id']), esc(next_p['title'])))
    top_nav = (' <span aria-hidden="true">·</span> '.join(top_nav_links))
    bottom_prev = ('<a class="btn" href="/practice/%s">← %s</a>' % (esc(prev_p['id']), esc(prev_p['title'])) if prev_p else '<span class="btn ghost" aria-disabled="true">← Previous</span>')
    bottom_next = ('<a class="btn" href="/practice/%s">%s →</a>' % (esc(next_p['id']), esc(next_p['title'])) if next_p else '<span class="btn ghost" aria-disabled="true">Next →</span>')
    bottom_nav = '<nav class="btn-row" aria-label="Problem navigation" style="justify-content:space-between;margin-top:16px">%s%s</nav>' % (bottom_prev, bottom_next)
    related_html = ''
    if related:
        related_html = ('<h3>Related problems</h3><ul style="line-height:1.9;padding-left:18px">' +
                        ''.join('<li><a class="link" href="/practice/%s">%s</a> <span class="pill %s">%s</span></li>' % (
                            esc(q['id']), esc(q['title']), esc(q['difficulty'].lower()), esc(q['difficulty'])) for q in related) +
                        '</ul>')
    ed = EDITORIALS.get(p['id']) or {}
    hints_html = ''.join(
        '<details class="hint-card"><summary>Hint %d</summary><p class="small muted" style="margin:8px 0 0;line-height:1.75">%s</p></details>'
        % (i + 1, rich_inline(h)) for i, h in enumerate(ed.get('hints') or [])
    )
    steps_html = ''.join('<li>%s</li>' % rich_inline(s) for s in (ed.get('steps') or []))
    video_html = ''
    if ed.get('videoUrl'):
        video_html = '<p style="margin:10px 0 0"><a class="btn small" href="%s" target="_blank" rel="noopener">Open video editorial</a></p>' % esc(ed['videoUrl'])
    editorial_html = (
        '<details class="editorial-card"><summary>Approach and reference solution (spoiler)</summary>' +
        '<p class="small muted" style="margin:8px 0;line-height:1.75">' + rich_inline(ed.get('approach') or '') + '</p>' +
        '<ol class="small muted" style="margin:0 0 10px;line-height:1.8;padding-left:18px">' + steps_html + '</ol>' +
        video_html +
        '<div class="small muted" style="margin:8px 0 4px">One verified reference solution (Python). Other valid approaches may exist.</div>' +
        '<pre class="code">' + esc(ed.get('solution') or '') + '</pre></details>'
    )
    desc = '%s — %s practice problem on CODE SQUARED. %s' % (
        p['title'], p['difficulty'], plain_statement(p.get('statement'), 120))
    problem_json = json.dumps(p, ensure_ascii=False).replace('</', '<\\/')
    canonical = 'https://codesquared.pages.dev/practice/' + p['id']
    return '''<!doctype html>
<html lang="en" data-section="practice">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>%(title)s - CODE SQUARED</title>
  <meta name="description" content="%(desc)s">
  <meta name="color-scheme" content="dark">
  <meta name="theme-color" content="#1a1d23">
  <meta name="robots" content="noindex,nofollow">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="manifest" href="/manifest.webmanifest">
%(fonts)s
  <link rel="stylesheet" href="/css/site.css">
  <link rel="stylesheet" href="/css/enterprise.css">
  <link rel="stylesheet" href="/css/app-shell.css">
  <link rel="canonical" href="%(canonical)s">
  <meta property="og:title" content="%(title)s - CODE SQUARED">
  <meta property="og:description" content="%(desc)s">
  <meta property="og:type" content="article">
  <meta property="og:url" content="%(canonical)s">
  <meta property="og:site_name" content="CODE SQUARED">
  <meta property="og:image" content="https://codesquared.pages.dev/og-image.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="CODE SQUARED - learn, practice, compile">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="%(title)s - CODE SQUARED">
  <meta name="twitter:description" content="%(desc)s">
</head>
<body>
  <div id="site-nav"></div>
  <main class="container">
    <section class="page-hero" style="padding-top:10px">
      <p class="small muted" style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><a href="/practice" style="color:#9ec1ff;text-decoration:none">← Back to Practice</a><span>%(top_nav)s</span></p>
      <h1>%(title)s</h1>
      <div class="meta">
        <span class="pill %(diff_class)s">%(difficulty)s</span>
        %(topics)s
        <span class="pill" id="solvedPill" style="display:none">Solved</span>
        <span class="pill" id="savedPill" style="display:none">Saved</span>
      </div>
    </section>
    <div class="split">
      <div class="panel">
        <div class="panel-head"><h2>Problem</h2><button class="btn" id="bookmarkBtn" type="button">Save</button></div>
        <div class="panel-body problem-desc">
          <p>%(statement)s</p>
          <h3>Input format</h3><p>%(input_format)s</p>
          <h3>Output format</h3><p>%(output_format)s</p>
          <h3>Constraints</h3><ul>%(constraints)s</ul>
          <h3>Examples</h3>%(examples)s
          <h3>Tests</h3><div id="tests">%(tests)s</div>
          <h3 style="margin-top:16px">Hints</h3>
          <p class="small muted" style="margin:0 0 8px">Reveal hints one at a time; open the editorial only after you have tried your own approach.</p>
          <div id="problemHints">%(hints_html)s</div>
          <h3 style="margin-top:16px">Editorial</h3>
          <div id="problemEditorial">%(editorial_html)s</div>
          %(related_html)s
          <div class="notes-box" style="margin-top:18px;border-top:1px solid var(--border);padding-top:14px">
            <h3 style="margin:0 0 6px">My notes</h3>
            <p class="small muted" style="margin:0 0 8px">Private to you. Saved in this browser and synced to your account when available.</p>
            <textarea id="notesArea" maxlength="4000" rows="4" aria-label="My notes for this problem" placeholder="Write your approach, edge cases or reminders…" style="width:100%%;background:#10151d;color:#dce5f2;border:1px solid var(--border);border-radius:10px;padding:10px 12px;font:inherit;line-height:1.6;resize:vertical"></textarea>
            <div class="btn-row" style="margin:10px 0 0"><button class="btn small" id="saveNotesBtn" type="button">Save notes</button><span id="notesStatus" class="status" role="status" aria-live="polite"></span></div>
          </div>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Compiler</h2><div class="btn-row" style="margin:0">
          <select id="langSel" aria-label="Language">%(lang_options)s</select>
          <button class="btn primary" id="loadCompiler" type="button">Load in compiler</button>
          <button class="btn primary" id="judgeBtn" type="button">Submit solution</button>
        </div></div>
        <div class="panel-body" style="padding:0">
          <div style="padding:12px 16px;border-bottom:1px solid var(--border)" class="small muted">
            Your draft for this problem and language is saved in this browser and restored when you return.
            <strong>Submit solution</strong> runs every test case on the verification service, shows a pass or fail result for each test, and records accepted solves on your account.
          </div>
          <textarea id="codeArea" spellcheck="false" aria-label="Starter code" style="width:100%%;min-height:180px;background:#10151d;color:#dce5f2;border:0;border-bottom:1px solid var(--border);padding:14px;font:13px/1.7 IBM Plex Mono,ui-monospace,monospace;resize:vertical;display:block">%(starter)s</textarea>
          <iframe id="compilerFrame" title="CODE SQUARED compiler" src="/playground?lang=%(pg_lang)s&only=1&embed=1" style="width:100%%;min-height:620px;border:0;display:block;background:#161a22"></iframe>
          <div style="padding:12px 16px;border-top:1px solid var(--border)">
            <div id="runStatus" class="status" role="status" aria-live="polite"></div><div id="runResults" style="margin-top:10px"></div>
          </div>
        </div>
      </div>
    </div>
    <section class="panel" id="submissions" style="margin-top:16px" aria-labelledby="mySubmissionsTitle">
      <div class="panel-head"><h2 id="mySubmissionsTitle">My submissions</h2><a class="btn ghost small" href="/profile#submissions">All submissions</a></div>
      <div class="panel-body"><div id="mySubmissions" class="small muted">Loading your submissions…</div></div>
    </section>
    <section class="panel" id="mentor" style="margin-top:16px" aria-labelledby="mentorTitle">
      <div class="panel-head"><h2 id="mentorTitle">Mentor</h2><span class="pill" id="mentorMode">Guided hints</span></div>
      <div class="panel-body problem-form">
        <p class="small muted" style="margin:0 0 10px;line-height:1.7">Ask for a hint or describe what is blocking you. When an AI provider is configured, replies are AI-generated; otherwise the mentor uses the built-in guided hints. It never has access to hidden test data.</p>
        <div class="btn-row" style="margin:0 0 10px">
          <button class="btn small" type="button" data-mentor-prompt="Give me a hint for this problem.">Hint</button>
          <button class="btn small" type="button" data-mentor-prompt="What edge cases should I check?">Edge cases</button>
          <button class="btn small" type="button" data-mentor-prompt="Explain the approach step by step.">Approach</button>
        </div>
        <label for="mentorInput">Your question</label>
        <textarea id="mentorInput" rows="2" maxlength="1200" placeholder="What are you stuck on?"></textarea>
        <div class="btn-row" style="margin:10px 0 0"><button class="btn primary" id="mentorAskBtn" type="button">Ask mentor</button><span id="mentorStatus" class="status" role="status" aria-live="polite"></span></div>
        <div id="mentorReply" class="small" style="margin-top:10px;line-height:1.75;white-space:pre-wrap"></div>
      </div>
    </section>
    <section class="panel" id="discussion" style="margin-top:16px" aria-labelledby="discussionTitle">
      <div class="panel-head"><h2 id="discussionTitle">Discussion &amp; solutions</h2><span class="pill">Signed-in learners</span></div>
      <div class="panel-body problem-form">
        <p class="small muted" style="margin:0 0 12px;line-height:1.7">Ask a question or share a solution with other learners. Be respectful; posts are visible to signed-in users and can be removed by their author or a platform admin.</p>
        <form id="postForm" novalidate>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px">
            <div><label for="postKind">Post type</label><select id="postKind"><option value="discussion">Question / discussion</option><option value="solution">Share a solution</option></select></div>
            <div><label for="postTitle">Title (optional)</label><input id="postTitle" type="text" maxlength="120" placeholder="Short summary"></div>
          </div>
          <div style="margin-top:10px"><label for="postBody">Message</label><textarea id="postBody" rows="3" maxlength="4000" placeholder="Explain your question or approach..."></textarea></div>
          <div id="solutionFields" hidden style="margin-top:10px">
            <div style="display:grid;grid-template-columns:minmax(150px,220px) minmax(0,1fr);gap:12px;align-items:end">
              <div><label for="postLang">Language</label><select id="postLang"><option value="python">Python</option><option value="javascript">Node.js</option><option value="c">C</option><option value="cpp">C++</option><option value="java">Java</option><option value="csharp">C#</option><option value="sql">SQL</option><option value="typescript">TypeScript</option><option value="go">Go</option><option value="rust">Rust</option><option value="react">React</option><option value="jts">JTS GO</option></select></div>
              <div><button class="btn small" type="button" id="copyCurrentCodeBtn">Copy my current code</button></div>
            </div>
            <div style="margin-top:10px"><label for="postCode">Solution code</label><textarea id="postCode" rows="6" maxlength="8000" spellcheck="false" placeholder="Paste your solution code"></textarea></div>
          </div>
          <div class="btn-row" style="margin:10px 0 0"><button class="btn primary" id="postSubmitBtn" type="submit">Post</button><span id="postStatus" class="status" role="status" aria-live="polite"></span></div>
        </form>
        <div class="divider" style="margin:18px 0 12px">Recent posts</div>
        <div class="btn-row" style="margin:0 0 10px" role="group" aria-label="Filter posts">
          <button type="button" class="btn small" data-post-filter="all">All</button>
          <button type="button" class="btn small ghost" data-post-filter="discussion">Discussions</button>
          <button type="button" class="btn small ghost" data-post-filter="solution">Solutions</button>
        </div>
        <div id="postList" class="small muted">Loading posts…</div>
      </div>
    </section>
    %(bottom_nav)s
    <noscript><p class="small muted" style="margin-top:12px">The statement, examples and starter code above are readable without JavaScript. Running code needs JavaScript.</p></noscript>
  </main>
%(footer)s
  <script>window.__PROBLEM__ = %(problem_json)s;</script>
  <script src="/js/site.js"></script>
  <script src="/js/auth.js"></script>
  <script src="/js/app-shell.js"></script>
  <script src="/js/compiler-protocol.js"></script>
  <script src="/js/compiler-bridge.js"></script>
  <script src="/js/problem-static.js"></script>
  <script src="/js/problem-extras.js"></script>
</body>
</html>
''' % {
        'title': esc(p['title']), 'desc': esc(desc), 'fonts': FONT_LINK, 'canonical': esc(canonical),
        'diff_class': esc(p['difficulty'].lower()), 'difficulty': esc(p['difficulty']), 'topics': topics,
        'statement': rich_inline(p.get('statement')), 'input_format': rich_inline(p.get('inputFormat')),
        'output_format': rich_inline(p.get('outputFormat')), 'constraints': constraints, 'examples': examples,
        'tests': tests, 'lang_options': lang_options, 'starter': esc(starter),
        'pg_lang': esc(playground_lang(first)), 'footer': FOOTER, 'problem_json': problem_json,
        'top_nav': top_nav, 'bottom_nav': bottom_nav, 'related_html': related_html,
        'hints_html': hints_html, 'editorial_html': editorial_html
    }


# ---------------------------------------------------------------- sitemap.xml
# Fixed sitemap last-modified date for deterministic --check runs. Update this
# date when public pages or content change.
SITEMAP_LASTMOD = '2026-12-21'


def sitemap_url(u):
    return '  <url><loc>%s</loc><lastmod>%s</lastmod></url>' % (esc(u), SITEMAP_LASTMOD)


def build_sitemap():
    # Public, crawlable pages that return HTTP 200 without a session.
    # Account-gated areas (/learn*, /practice*, /problem*, /profile, /admin,
    # /institution, /batches, /awards, /account) are noindex and disallowed in
    # robots.txt, and /playground redirects to the standalone playground origin,
    # so none of them belong in the main-site sitemap. The playground origin has
    # its own sitemap below.
    base = ['', 'contests', 'compete', 'leaderboard', 'interview',
            'challenges', 'games', 'community', 'pricing', 'about', 'privacy',
            'terms', 'contact']
    urls = ['https://codesquared.pages.dev/' + (b if b else '') for b in base]
    body = '\n'.join(sitemap_url(u) for u in urls)
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s\n</urlset>\n' % body


def build_playground_sitemap():
    origin = 'https://playgroundofcodesquared.pages.dev'
    urls = [origin + '/', origin + '/editor']
    for lang in LANGS:
        urls.append(origin + '/editor/' + lang['key'] + '/')
    body = '\n'.join(sitemap_url(u) for u in urls)
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s\n</urlset>\n' % body


def build_playground_language_pages():
    """Generate one self-canonical editor document for every supported language."""
    template_path = os.path.join(ROOT, 'playground-site', 'editor.html')
    with open(template_path, encoding='utf-8') as f:
        template = f.read()
    origin = 'https://playgroundofcodesquared.pages.dev'
    for lang in LANGS:
        key = lang['key']
        url = origin + '/editor/' + key + '/'
        label = lang['label']
        blurb = lang['blurb']
        page = template
        replacements = (
            ('<title>CODE SQUARED Playground - Editor</title>',
             '<title>CODE SQUARED Playground - ' + esc(label) + '</title>'),
            ('content="CODE SQUARED Playground is a browser compiler for 19 languages, frameworks and runtimes, including Python, C, C++, Java, C#, Node.js, React, Go, SQL, and CODE SQUARED\'s own JTS GO teaching language (separate from Go). Pick a language, write code, run it, and watch the terminal, plots, and visual output."',
             'content="' + esc(blurb) + ' Run it in the browser with terminal input and visual output."'),
            ('href="https://playgroundofcodesquared.pages.dev/editor"',
             'href="' + esc(url) + '"'),
            ('content="https://playgroundofcodesquared.pages.dev/editor"',
             'content="' + esc(url) + '"'),
            ('content="CODE SQUARED Playground - Editor"',
             'content="CODE SQUARED Playground - ' + esc(label) + '"'),
            ('content="Choose from 19 languages, frameworks and runtimes, including Python, C, C++, Java, C#, Node.js, React, Go, SQL, and CODE SQUARED\'s own JTS GO teaching language (separate from Go), and run code in the browser with terminal input and visual output."',
             'content="' + esc(blurb) + ' Run it in the browser with terminal input and visual output."'),
            ('<meta name="twitter:title" content="CODE SQUARED Playground - Editor">',
             '<meta name="twitter:title" content="CODE SQUARED Playground - ' + esc(label) + '">'),
            ('<meta name="twitter:description" content="Choose from 19 languages, frameworks and runtimes, including Python, C, C++, Java, C#, Node.js, React, Go, SQL, and CODE SQUARED\'s own JTS GO teaching language (separate from Go), and run code in the browser with terminal input and visual output.">',
             '<meta name="twitter:description" content="' + esc(blurb) + ' Run it in the browser with terminal input and visual output.">'),
        )
        for old, new in replacements:
            # The canonical link and og:url both use the first two patterns;
            # replace all occurrences so neither is left pointing at /editor.
            page = page.replace(old, new)
        page = page.replace('href="./', 'href="/').replace('src="./', 'src="/')
        write(os.path.join('playground-site', 'editor', key, 'index.html'), page)


def main():
    # Validate every language referenced by the data is known.
    for p in PROBLEMS:
        for l in (p.get('supportedLanguages') or []):
            assert l in LABELS, 'unknown language %s in %s' % (l, p['id'])
    ids = [p['id'] for p in PROBLEMS]
    assert len(set(ids)) == len(ids), 'duplicate problem ids'

    write('practice.html', build_practice())
    for index, p in enumerate(PROBLEMS):
        write(os.path.join('practice', p['id'] + '.html'), build_problem_page(p, index, PROBLEMS))
    write('sitemap.xml', build_sitemap())
    write(os.path.join('playground-site', 'sitemap.xml'), build_playground_sitemap())
    build_playground_language_pages()
    if CHECK:
        print('build_static: all generated files are up to date (%d problems)' % len(PROBLEMS))
    else:
        print('build_static: wrote practice.html, sitemaps, %d language editor pages and %d problem pages' % (len(LANGS), len(PROBLEMS)))


if __name__ == '__main__':
    main()
