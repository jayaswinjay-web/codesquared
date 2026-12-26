#!/usr/bin/env python3
"""Generate the learning platform from data/lessons.json.

  python tools/build_lessons.py          # write learn/<track>.html, learn/<track>/<lesson>.html
  python tools/build_lessons.py --check  # fail if generated files are stale

Structure (full tutorial courses; an account is required to open them):

    /learn                       course catalog (existing learn.html)
    /learn/<track>               course overview: outcomes, syllabus, modules
    /learn/<track>/lesson-N      full lesson: explanation, syntax, example,
                                 expected output, exercises, quiz and compiler

Every lesson page is static HTML, served only after the Pages middleware verifies a session.
"""
import json
import os
import re
import sys
import html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHECK = '--check' in sys.argv
SITE = 'https://codesquared.pages.dev'

with open(os.path.join(ROOT, 'data', 'tracks.json'), encoding='utf-8') as _tf:
    TRACKS = json.load(_tf)

LANG_LABEL = {'python': 'Python', 'c': 'C', 'cpp': 'C++', 'java': 'Java', 'javascript': 'Node.js', 'csharp': 'C#', 'node': 'Node.js', 'react': 'React', 'jts': 'JTS GO'}

with open(os.path.join(ROOT, 'data', 'lessons.json'), encoding='utf-8') as f:
    LESSONS = json.load(f)

BY_TRACK = {}
for l in LESSONS:
    BY_TRACK.setdefault(l['track'], []).append(l)

FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n'
         '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
         '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">')

EXTRA_STYLE = '''<style>
  .lesson-head { background:var(--panel); border:1px solid var(--border); border-radius:20px; padding:26px 28px; margin:0 0 16px; }
  .lesson-head .eyebrow { margin-bottom:8px; }
  .lesson-layout { display:grid; grid-template-columns:minmax(0,1fr) 280px; gap:22px; align-items:start; margin-top:0; }
  .lesson-main, .lesson-aside { min-width:0; }
  .lesson-aside { position:sticky; top:16px; display:grid; gap:14px; }
  .lesson-foot [aria-disabled="true"] { opacity:.5; pointer-events:none; }
  .lesson-toc ul { list-style:none; margin:0; padding:0; display:grid; gap:8px; font-size:14px; }
  .lesson-toc a { color:var(--muted); text-decoration:none; }
  .lesson-toc a:hover { color:var(--text); }
  .lesson-section { background:var(--panel); border:1px solid var(--border); border-radius:16px; padding:20px 22px; margin-bottom:16px; }
  .lesson-section > h2:first-child { margin-top:0; }
  .lesson-section h2 { font-size:21px; letter-spacing:-.01em; margin:0 0 10px; }
  .lesson-section h3 { font-size:16px; margin:18px 0 8px; }
  .lesson-section p { line-height:1.8; color:var(--text); }
  .lesson-section .muted { color:var(--muted); }
  .lesson-section code { font-family:"IBM Plex Mono",ui-monospace,monospace; font-size:.92em; background:#0f131b; border:1px solid var(--border); border-radius:6px; padding:1px 5px; }
  .lesson-section pre code { background:transparent; border:0; padding:0; font-size:inherit; }
  .objectives-list, .lesson-bullets { margin:10px 0 0; padding-left:20px; line-height:1.85; }
  .lesson-bullets li, .objectives-list li { margin-bottom:6px; }
  .syntax-block { margin-top:0; }
  .example-grid { display:grid; gap:12px; }
  .output-panel { border:1px solid var(--border); border-radius:14px; overflow:hidden; background:#0f131b; }
  .output-panel-top { display:flex; justify-content:space-between; align-items:center; padding:9px 14px; background:#1a202b; border-bottom:1px solid var(--border); }
  .output-panel pre { margin:0; padding:14px; overflow:auto; font-family:"IBM Plex Mono",ui-monospace,monospace; font-size:13.5px; line-height:1.7; color:#cfe6d4; }
  .exercise-card { border:1px solid var(--border); border-radius:12px; padding:14px 16px; background:#141a25; margin-top:12px; }
  .exercise-card h3 { margin:0 0 6px; font-size:15px; }
  .exercise-card details { margin-top:10px; }
  .exercise-card summary { cursor:pointer; color:#9ec1ff; font-size:14px; }
  .exercise-card details pre { margin:10px 0 0; padding:12px; overflow:auto; background:#0f131b; border:1px solid var(--border); border-radius:10px; font-family:"IBM Plex Mono",ui-monospace,monospace; font-size:13px; line-height:1.65; }
  .quiz-card { border:1px solid var(--border); border-radius:12px; padding:14px 16px; background:#141a25; margin-top:12px; }
  .quiz-q { margin:0 0 10px; line-height:1.65; }
  .quiz-options { display:grid; gap:8px; }
  .quiz-opt { text-align:left; background:#0f131b; color:var(--text); border:1px solid var(--border); border-radius:10px; padding:10px 12px; font:inherit; font-size:14px; cursor:pointer; line-height:1.5; }
  .quiz-opt:hover { border-color:#4c8dff; }
  .quiz-opt.correct { border-color:#2ea043; background:#10261a; }
  .quiz-opt.wrong { border-color:#d9534f; background:#2a1414; }
  .quiz-feedback { margin:10px 0 0; font-size:14px; line-height:1.65; color:var(--muted); min-height:1px; }
  .quiz-feedback.ok { color:#7ee2a8; }
  .quiz-feedback.bad { color:#ffb4ad; }
  .lesson-foot { display:flex; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-top:28px; padding-top:18px; border-top:1px solid var(--border); }
  .course-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; margin-top:14px; }
  .course-card { background:var(--panel); border:1px solid var(--border); border-radius:16px; padding:18px 20px; }
  .course-card h3 { margin:0 0 8px; font-size:16px; }
  .course-card p, .course-card li { line-height:1.8; }
  .course-card ul, .course-card ol { margin:8px 0 0; padding-left:20px; }
  .lesson-desc { display:block; margin-top:4px; color:var(--muted); font-size:12.5px; line-height:1.55; }
  .lesson-row { display:grid; grid-template-columns:38px minmax(0,1fr) auto; gap:10px; align-items:start; padding:11px 12px; border:1px solid var(--border); border-radius:12px; background:#141a25; list-style:none; }
  .lesson-row.read { border-color:#2d5c43; }
  .lesson-list { display:grid; gap:8px; padding:0; margin:10px 0 0; }
  .lesson-num { color:#9ec1ff; font-family:"IBM Plex Mono",ui-monospace,monospace; font-size:13px; padding-top:3px; }
  .lesson-link { font-weight:600; text-decoration:none; color:var(--text); }
  .lesson-link:hover { color:#9ec1ff; }
  .lesson-lang { font-size:12px; color:var(--muted); border:1px solid var(--border); border-radius:999px; padding:3px 8px; white-space:nowrap; }
  .lesson-section code { overflow-wrap:anywhere; }
  #lessonStatus { white-space:normal; }
  @media (max-width: 1100px) { .lesson-layout { grid-template-columns:minmax(0,1fr); } .lesson-aside { position:static; } .course-grid { grid-template-columns:1fr; } .lesson-head { padding:20px 18px; border-radius:16px; } }
</style>'''


def esc(s):
    return html.escape(str(s if s is not None else ''), quote=True)


def inline(text):
    s = esc(text)
    s = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', s)
    s = re.sub(r'`([^`]+)`', r'<code>\1</code>', s)
    return s


def render_body(text):
    out = []
    bullets = []

    def flush():
        if bullets:
            out.append('<ul class="lesson-bullets">' + ''.join('<li>%s</li>' % inline(b) for b in bullets) + '</ul>')
            bullets.clear()

    for raw in str(text or '').splitlines():
        line = raw.strip()
        if not line:
            flush()
            continue
        if line.startswith('- '):
            bullets.append(line[2:].strip())
            continue
        if line.startswith('* '):
            bullets.append(line[2:].strip())
            continue
        flush()
        out.append('<p>%s</p>' % inline(line))
    flush()
    return '\n'.join(out)


def head(title, description, canonical, extra_head=''):
    return '''<!doctype html>
<html lang="en" data-section="learn">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>%s - CODE SQUARED</title>
  <meta name="description" content="%s">
  <meta name="color-scheme" content="dark">
  <meta name="theme-color" content="#1a1d23">
  <meta name="robots" content="noindex,nofollow">
  <link rel="canonical" href="%s">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="manifest" href="/manifest.webmanifest">
  %s
  <link rel="stylesheet" href="/styles.css">
  <link rel="stylesheet" href="/landing.css">
  <link rel="stylesheet" href="/css/site.css">
  <link rel="stylesheet" href="/css/enterprise.css">
  <link rel="stylesheet" href="/css/app-shell.css">
  %s
  <meta property="og:title" content="%s - CODE SQUARED">
  <meta property="og:description" content="%s">
  <meta property="og:type" content="article">
  <meta property="og:url" content="%s">
  <meta property="og:site_name" content="CODE SQUARED">
  <meta property="og:image" content="https://codesquared.pages.dev/og-image.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="CODE SQUARED - learn, practice, compile">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="%s - CODE SQUARED">
  <meta name="twitter:description" content="%s">
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>''' % (esc(title), esc(description), esc(canonical), FONTS, extra_head, esc(title), esc(description), esc(canonical), esc(title), esc(description))


FOOTER = ('<footer class="footer"><div class="footer-inner"><span>CODE SQUARED</span><span class="small">'
          '<a class="link" href="/practice">Practice</a> &middot; <a class="link" href="/learn">Learn</a> &middot; '
          '<a class="link" href="/compete">Compete</a> &middot; <a class="link" href="/pricing">Pricing</a> &middot; '
          '<a class="link" href="/about">About</a> &middot; <a class="link" href="/privacy">Privacy</a> &middot; '
          '<a class="link" href="/terms">Terms</a> &middot; <a class="link" href="/contact">Contact</a>'
          '</span></div></footer>')

NOCHEM = ('<noscript><div class="notice" style="margin:12px 0">Lesson text works without JavaScript. '
          'The compiler, quiz and account progress need JavaScript.</div></noscript>')


def track_page(track):
    lessons = BY_TRACK.get(track['id'], [])
    others = [t for t in TRACKS if t['id'] != track['id']]
    mod_html = []
    modules = track.get('modules', [])

    for mi in range(0, len(lessons), 5):
        mod = lessons[mi:mi + 5]
        mnum = mi // 5
        mtitle = modules[mnum][0] if mnum < len(modules) else ('Module %d' % (mnum + 1))
        mdesc = modules[mnum][1] if mnum < len(modules) else ''
        items = []
        for li, l in enumerate(mod):
            n = mi + li + 1
            items.append(
                '          <li class="lesson-row" id="read-%s">'
                '<span class="lesson-num">%02d</span>'
                '<span><a class="lesson-link" href="/learn/%s/lesson-%d">%s</a>'
                '<span class="lesson-desc">%s</span></span>'
                '<span class="lesson-lang">%s</span></li>' % (
                    esc(l['id']), n, esc(track['id']), n, esc(l['title']),
                    esc(l.get('summary') or l['description']), esc(LANG_LABEL.get(l['lang'], l['lang']))))
        mod_html.append(
            '      <section class="module-card">\n'
            '        <h3 class="module-title">Module %d: %s <span class="muted small">&middot; lessons %d&#8211;%d</span></h3>\n'
            '        <p class="small muted" style="margin:4px 0 0">%s</p>\n'
            '        <ul class="lesson-list">\n%s\n        </ul>\n'
            '      </section>' % (
                mnum + 1, esc(mtitle), mi + 1, mi + len(mod), esc(mdesc), '\n'.join(items)))

    import json as _json
    json_map = _json.dumps({l['id']: track['id'] for l in lessons})
    outcomes = '\n'.join('            <li>%s</li>' % inline(o) for o in track.get('outcomes', []))
    prereqs = '\n'.join('            <li>%s</li>' % inline(p) for p in track.get('prerequisites', []))
    lesson_count = len(lessons)
    quiz_count = sum(len(l.get('quiz') or []) for l in lessons)
    ex_count = sum(len(l.get('exercises') or []) for l in lessons)

    body = head(track['name'] + ' course', track['summary'] + ' %d complete lessons with examples, exercises and quizzes. Sign in to open them.' % lesson_count, SITE + '/learn/' + track['id'], EXTRA_STYLE)
    body += '''
  <div id="site-nav"></div>
  <main class="container" id="main">
    <nav class="crumbs small muted" aria-label="Breadcrumb"><a class="link" href="/">Home</a> &#8250; <a class="link" href="/learn">Learn</a> &#8250; <span>%s</span></nav>
    <header class="track-hero" style="--dot:%s">
      <div>
        <p class="eyebrow">Course track</p>
        <h1 style="margin:6px 0">%s</h1>
        <p class="muted" style="max-width:760px;line-height:1.75">%s</p>
        <div class="meta" style="margin-top:12px"><span class="pill %s">%s</span><span class="pill">%d lessons</span><span class="pill">%s</span><span class="pill">Account required</span></div>
      </div>
      <div class="btn-row" style="flex-direction:column;align-items:flex-start">
        <a class="btn primary" href="/learn/%s/lesson-1">Start lesson 1</a>
        <a class="btn ghost" href="/practice">Practice problems</a>
      </div>
    </header>

    <div class="notice" style="margin:16px 0">Signed-in learners only: <strong id="trackProgress">open a lesson to begin</strong>. Lesson progress is saved to your account when signed in and kept in this browser.</div>

    <div class="course-grid">
      <section class="course-card">
        <h3>About this course</h3>
        <p>%s</p>
      </section>
      <section class="course-card">
        <h3>What you will learn</h3>
        <ul>
%s
        </ul>
      </section>
      <section class="course-card">
        <h3>Who this course is for</h3>
        <p>%s</p>
        <h3 style="margin-top:14px">Prerequisites</h3>
        <ul>
%s
        </ul>
      </section>
      <section class="course-card">
        <h3>How each lesson works</h3>
        <ol>
          <li><strong>Concept</strong> &mdash; clear explanation and learning goals.</li>
          <li><strong>Syntax and examples</strong> &mdash; complete code with expected output.</li>
          <li><strong>Run it yourself</strong> &mdash; the example runs in the in-page compiler.</li>
          <li><strong>Exercises and quiz</strong> &mdash; practice immediately and check your understanding.</li>
        </ol>
        <p class="small muted" style="margin-top:10px">%d lessons &middot; %d worked exercises &middot; %d quiz questions &middot; estimated %s</p>
      </section>
    </div>

    <div class="track-cols">
      <div>
        <section class="section-head" style="margin:22px 0 4px"><h2>Course content</h2><p class="muted small" style="margin:4px 0 0">%d lessons across %d modules</p></section>
%s
      </div>
      <aside class="track-side">
        <div class="card">
          <h3 style="margin:0 0 8px">Other tracks</h3>
          <ul style="list-style:none;margin:0;padding:0;display:grid;gap:8px">
%s
          </ul>
        </div>
        <div class="card" style="margin-top:14px">
          <h3 style="margin:0 0 8px">How to learn with CODE SQUARED</h3>
          <ol style="margin:0;padding-left:18px;line-height:1.9" class="small muted">
            <li>Read the concept and syntax section.</li>
            <li>Run the example, then change it and run it again.</li>
            <li>Complete the exercises and quick quiz.</li>
            <li>Move to the next lesson or solve matching practice problems.</li>
          </ol>
        </div>
      </aside>
    </div>
  </main>
''' % (esc(track['name']), esc(track['color']), esc(track['name'] + ' course'), esc(track['summary']),
       esc(str(track['level']).lower()), esc(track['level']), lesson_count, esc(track['hours']),
       esc(track['id']), esc(track.get('about', track['summary'])), outcomes,
       esc(track.get('audience', '')), prereqs, ex_count, quiz_count, ex_count,
       esc(track['hours']), lesson_count, len(mod_html), '\n'.join(mod_html),
       '\n'.join('            <li><a class="link" href="/learn/%s">%s</a></li>' % (esc(t['id']), esc(t['name'])) for t in others))
    body += '''  %s
  <script>
    window.__LESSON_TRACKS = %s;
  </script>
  <script src="/js/site.js"></script>
  <script src="/js/auth.js"></script>
  <script src="/js/app-shell.js"></script>
  <script src="/js/achievements.js"></script>
  <script src="/js/lessons.js"></script>
</body>
</html>
''' % (FOOTER, json_map)
    return body


def lesson_page(track, lesson, prev_lesson, next_lesson, number):
    lang = LANG_LABEL.get(lesson['lang'], lesson['lang'])
    total = len(BY_TRACK.get(track['id'], []))
    summary = lesson.get('summary') or lesson['description']
    body = head(lesson['title'], summary, SITE + '/learn/%s/lesson-%d' % (track['id'], number), EXTRA_STYLE)
    nav = '''    <nav class="crumbs small muted" aria-label="Breadcrumb"><a class="link" href="/">Home</a> &#8250; <a class="link" href="/learn">Learn</a> &#8250; <a class="link" href="/learn/%s">%s</a> &#8250; <span>%s</span></nav>'''
    nav %= (esc(track['id']), esc(track['name']), esc(lesson['title']))
    prev_html = ('<a class="btn" href="/learn/%s/lesson-%d">&#8592; Previous</a>' % (esc(track['id']), number - 1) if prev_lesson else '<span class="btn ghost" aria-disabled="true">&#8592; Previous</span>')
    next_html = ('<a class="btn primary" href="/learn/%s/lesson-%d">Next &#8594;</a>' % (esc(track['id']), number + 1) if next_lesson else '<a class="btn primary" href="/practice">Practice problems</a>')

    objectives = lesson.get('objectives') or []
    obj_html = '\n'.join('          <li>%s</li>' % inline(o) for o in objectives)

    sections = lesson.get('sections') or []
    sections_html = []
    toc = ['<li><a href="#overview">What you\'ll learn</a></li>']
    for i, sec in enumerate(sections):
        heading = sec.get('heading', 'Concept')
        sections_html.append('<section class="lesson-section" id="section-%d"><h2>%s</h2>\n%s\n</section>' % (i + 1, esc(heading), render_body(sec.get('body', ''))))
        toc.append('<li><a href="#section-%d">%s</a></li>' % (i + 1, esc(heading)))

    syntax = lesson.get('syntax') or lesson['code']
    syntax_html = ('<section class="lesson-section" id="syntax"><h2>Syntax</h2>\n'
                   '<div class="code-panel"><div class="code-panel-top"><span class="mono small muted">%s syntax</span><span class="small muted">reference</span></div>'
                   '<pre class="code-block syntax-block" tabindex="0" aria-label="%s syntax example"><code>%s</code></pre></div></section>' % (esc(lang), esc(lang), esc(syntax)))

    output = lesson.get('output') or ''
    output_html = ''
    if output:
        output_html = ('<div class="output-panel"><div class="output-panel-top"><span class="mono small muted">Output</span><span class="small muted">expected result</span></div>'
                       '<pre tabindex="0" aria-label="Expected output">%s</pre></div>' % esc(output))

    explanation = lesson.get('explanation') or ''
    example_html = '''<section class="lesson-section" id="example">
      <h2>Example</h2>
      <p class="small muted">Read the code and predict the output, then press <strong>Run example</strong> to execute it in the compiler. Edit the code and run it again to experiment.</p>
      <div class="example-grid">
        <div class="code-panel">
          <div class="code-panel-top"><span class="mono small muted">%s</span><span class="small muted">runs in your browser</span></div>
          <pre class="code-block example-code" tabindex="0" aria-label="%s example code"><code>%s</code></pre>
        </div>
        %s
      </div>
      %s
      <div class="btn-row" style="margin-top:12px">
        <button class="btn primary" id="runExampleBtn" type="button" data-lang="%s" data-lesson="%s">Run example</button>
        <button class="btn" id="markReadBtn" type="button" data-lesson="%s">Mark lesson read</button>
        <span class="status" id="lessonStatus" role="status" aria-live="polite"></span>
      </div>
      <div class="lesson-frame" style="margin-top:14px">
        <iframe id="lessonCompiler" title="CODE SQUARED compiler" src="/playground?lang=%s&only=1&embed=1" style="width:100%%;min-height:620px;border:0;display:block;background:#161a22"></iframe>
      </div>
    </section>''' % (
        esc(lang), esc(lang), esc(lesson['code']), output_html,
        ('<p>%s</p>' % inline(explanation)) if explanation else '',
        esc(lesson['lang']), esc(lesson['id']), esc(lesson['id']), esc(lesson['lang']))

    exercises = lesson.get('exercises') or []
    ex_html = []
    for i, ex in enumerate(exercises, 1):
        ex_html.append('''        <div class="exercise-card">
          <h3>Exercise %d</h3>
          <p style="margin:0;line-height:1.75">%s</p>
          %s
          %s
        </div>''' % (
            i, inline(ex.get('prompt', '')),
            ('<details><summary>Show hint</summary><p class="small muted" style="margin:8px 0 0">%s</p></details>' % inline(ex.get('hint', ''))) if ex.get('hint') else '',
            ('<details><summary>Show solution</summary><pre tabindex="0" aria-label="Exercise %d solution code"><code>%s</code></pre></details>' % (i, esc(ex.get('solution', '')))) if ex.get('solution') else ''))
    exercises_html = ''
    if ex_html:
        exercises_html = '<section class="lesson-section" id="exercises"><h2>Try it yourself</h2>\n<p class="small muted">Write your attempt in the compiler above, then reveal the hint or solution to compare.</p>\n%s\n</section>' % '\n'.join(ex_html)

    key_points = lesson.get('keyPoints') or []
    key_html = ''
    if key_points:
        key_html = '<section class="lesson-section" id="takeaways"><h2>Key takeaways</h2>\n<ul class="lesson-bullets">\n%s\n</ul></section>' % '\n'.join('        <li>%s</li>' % inline(k) for k in key_points)

    pitfalls = lesson.get('pitfalls') or []
    pit_html = ''
    if pitfalls:
        pit_html = '<section class="lesson-section" id="mistakes"><h2>Common mistakes to avoid</h2>\n<ul class="lesson-bullets">\n%s\n</ul></section>' % '\n'.join('        <li>%s</li>' % inline(p) for p in pitfalls)

    quiz = lesson.get('quiz') or []
    quiz_html = ''
    if quiz:
        cards = []
        for qi, q in enumerate(quiz, 1):
            opts = q.get('options') or []
            opt_html = '\n'.join(
                '            <button type="button" class="quiz-opt" data-i="%d">%s. %s</button>' % (oi, chr(65 + oi), inline(o))
                for oi, o in enumerate(opts))
            cards.append('''        <div class="quiz-card" data-quiz data-answer="%d" data-explain="%s">
          <p class="quiz-q"><strong>%d.</strong> %s</p>
          <div class="quiz-options">
%s
          </div>
          <p class="quiz-feedback" role="status" aria-live="polite"></p>
        </div>''' % (int(q.get('answer', 0)), esc(q.get('explanation', '')), qi, inline(q.get('question', '')), opt_html))
        quiz_html = '<section class="lesson-section" id="quiz"><h2>Quick quiz</h2>\n<p class="small muted">Choose an answer to check your understanding.</p>\n%s\n</section>' % '\n'.join(cards)

    toc.extend(['<li><a href="#syntax">Syntax</a></li>', '<li><a href="#example">Example</a></li>'])
    if exercises_html:
        toc.append('<li><a href="#exercises">Try it yourself</a></li>')
    if key_html:
        toc.append('<li><a href="#takeaways">Key takeaways</a></li>')
    if pit_html:
        toc.append('<li><a href="#mistakes">Common mistakes</a></li>')
    if quiz_html:
        toc.append('<li><a href="#quiz">Quick quiz</a></li>')
    toc_html = '\n'.join('          %s' % t for t in toc)

    body += '''
  <div id="site-nav"></div>
  <main class="container" id="main">
%s
    <header class="lesson-head">
      <p class="eyebrow">%s &#183; lesson %02d of %d</p>
      <h1 style="margin:6px 0">%s</h1>
      <p class="muted" style="max-width:820px;line-height:1.75">%s</p>
      <div class="meta" style="margin-top:12px"><span class="pill">%s</span><span class="pill">%s</span><span class="pill">%s</span><span class="pill">Included</span></div>
    </header>
%s
    <div class="lesson-layout">
      <article class="lesson-main">
        <section class="lesson-section" id="overview">
          <h2>What you\'ll learn</h2>
          <p>%s</p>
          <ul class="objectives-list">
%s
          </ul>
        </section>
%s
%s
%s
%s
%s
%s
%s
      </article>
      <aside class="lesson-aside">
        <div class="card lesson-toc">
          <h3 style="margin:0 0 10px">On this page</h3>
          <ul>
%s
          </ul>
        </div>
        <div class="card">
          <h3 style="margin:0 0 8px">%s</h3>
          <p class="small muted" style="line-height:1.7;margin:0 0 10px">Lesson %02d of %d &middot; %s</p>
          <a class="btn" href="/learn/%s" style="display:block;text-align:center">Back to course</a>
        </div>
      </aside>
    </div>

    <nav class="lesson-foot" aria-label="Lesson navigation">
      %s
      <a class="btn ghost" href="/learn/%s">Track overview</a>
      %s
    </nav>
  </main>
''' % (
        nav, esc(track['name']), number, total, esc(lesson['title']), esc(summary), esc(track['level']), esc(str(lesson.get('minutes', 15)) + ' min'), esc(lang), NOCHEM,
        inline(summary), obj_html,
        '\n'.join(sections_html), syntax_html, example_html, exercises_html, key_html, pit_html, quiz_html,
        toc_html, esc(track['name']), number, total, esc(lang), esc(track['id']),
        prev_html, esc(track['id']), next_html)
    body += '''  %s
  <script src="/js/site.js"></script>
  <script src="/js/auth.js"></script>
  <script src="/js/app-shell.js"></script>
  <script src="/js/compiler-protocol.js"></script>
  <script src="/js/compiler-bridge.js"></script>
  <script src="/js/lessons.js"></script>
</body>
</html>
''' % FOOTER
    return body


def build():
    written = []
    os.makedirs(os.path.join(ROOT, 'learn'), exist_ok=True)
    for track in TRACKS:
        lessons = BY_TRACK.get(track['id'], [])
        if not lessons:
            continue
        path = os.path.join(ROOT, 'learn', track['id'] + '.html')
        content = track_page(track)
        if not CHECK:
            with open(path, 'w', encoding='utf-8', newline='\n') as f:
                f.write(content)
        else:
            with open(path, encoding='utf-8') as f:
                if f.read() != content:
                    raise SystemExit('STALE ' + os.path.relpath(path, ROOT) + ' - run tools/build_lessons.py')
        tdir = os.path.join(ROOT, 'learn', track['id'])
        os.makedirs(tdir, exist_ok=True)
        for i, lesson in enumerate(lessons):
            prev_l = lessons[i - 1] if i > 0 else None
            next_l = lessons[i + 1] if i < len(lessons) - 1 else None
            lpath = os.path.join(tdir, 'lesson-%d.html' % (i + 1))
            lcontent = lesson_page(track, lesson, prev_l, next_l, i + 1)
            if not CHECK:
                with open(lpath, 'w', encoding='utf-8', newline='\n') as f:
                    f.write(lcontent)
            else:
                with open(lpath, encoding='utf-8') as f:
                    if f.read() != lcontent:
                        raise SystemExit('STALE ' + os.path.relpath(lpath, ROOT) + ' - run tools/build_lessons.py')
        written.append(('%s (%d lessons)' % (track['id'], len(lessons))))
    return written


if __name__ == '__main__':
    if CHECK:
        build()
        print('build_lessons: all lesson pages are up to date')
    else:
        print('build_lessons: wrote', ', '.join(build()))
