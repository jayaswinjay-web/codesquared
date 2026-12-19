#!/usr/bin/env python3
"""Generate the learning roadmap from data/lessons.json.

  python tools/build_lessons.py          # write learn/<track>.html, learn/<track>/<lesson>.html
  python tools/build_lessons.py --check  # fail if generated files are stale

Structure (W3Schools-style roadmap; an account is required to open it):

    /learn                       catalogue of tracks (existing learn.html)
    /learn/<track>               syllabus: modules, lessons, progress
    /learn/<track>/<lNN>.html    lesson page: concept, code, compiler, next/prev

Every lesson page is static HTML, served only after the Pages middleware verifies a session.
"""
import json, os, sys, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHECK = '--check' in sys.argv
SITE = 'https://codesquared.pages.dev'

TRACKS = [
    {'id': 'python-basics', 'name': 'Python Basics', 'level': 'Beginner', 'color': '#3b82f6',
     'summary': 'Start programming with Python: variables, input, decisions, loops, functions, collections, files, OOP, and small projects.',
     'lang': 'python'},
    {'id': 'c', 'name': 'C', 'level': 'Beginner', 'color': '#a8b9cc',
     'summary': 'Learn the language behind most systems courses: compilation, data types, control flow, arrays, strings, pointers, structs, and file I/O.',
     'lang': 'c'},
    {'id': 'cpp', 'name': 'C++', 'level': 'Intermediate', 'color': '#659ad2',
     'summary': 'Object-oriented C++ with the STL: classes, overloading, containers, algorithms, templates, and exception handling.',
     'lang': 'cpp'},
    {'id': 'java', 'name': 'Java', 'level': 'Intermediate', 'color': '#e76f00',
     'summary': 'Java from classes and objects to collections, generics, streams, exceptions, and small application projects.',
     'lang': 'java'},
    {'id': 'data-structures', 'name': 'Data Structures', 'level': 'Intermediate', 'color': '#7c8cf8',
     'summary': 'Arrays, stacks, queues, linked lists, trees, heaps, hash tables, and graphs — implemented and executed live.',
     'lang': 'python'},
    {'id': 'algorithms', 'name': 'Algorithms', 'level': 'Advanced', 'color': '#f0a020',
     'summary': 'Recursion, sorting, searching, dynamic programming, greedy algorithms, graph algorithms, and complexity analysis.',
     'lang': 'python'},
]

LANG_LABEL = {'python': 'Python', 'c': 'C', 'cpp': 'C++', 'java': 'Java', 'javascript': 'Node.js', 'csharp': 'C#', 'node': 'Node.js', 'react': 'React', 'jts': 'JTS GO'}

with open(os.path.join(ROOT, 'data', 'lessons.json'), encoding='utf-8') as f:
    LESSONS = json.load(f)

BY_TRACK = {}
for l in LESSONS:
    BY_TRACK.setdefault(l['track'], []).append(l)


def esc(s):
    return html.escape(str(s if s is not None else ''), quote=True)


FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n'
         '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
         '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">')


def head(title, description, canonical, extra_head=''):
    return '''<!doctype html>
<html lang="en">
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
  <meta property="og:title" content="%s - CODE SQUARED">
  <meta property="og:description" content="%s">
  <meta property="og:type" content="article">
  <meta property="og:url" content="%s">
  <meta property="og:site_name" content="CODE SQUARED">
%s
</head>
<body>''' % (esc(title), esc(description), esc(canonical), FONTS, esc(title), esc(description), esc(canonical), extra_head)


FOOTER = ('<footer class="footer"><div class="footer-inner"><span>CODE SQUARED</span><span class="small">'
          '<a class="link" href="/practice">Practice</a> · <a class="link" href="/learn">Learn</a> · '
          '<a class="link" href="/compete">Compete</a> · <a class="link" href="/pricing">Pricing</a> · '
          '<a class="link" href="/about">About</a> · <a class="link" href="/privacy">Privacy</a> · '
          '<a class="link" href="/terms">Terms</a> · <a class="link" href="/contact">Contact</a>'
          '</span></div></footer>')

NOCHEM = ('<noscript><div class="notice" style="margin:12px 0">This lesson page works without JavaScript. '
          'The compiler needs JavaScript to run the examples.</div></noscript>')


def track_page(track):
    lessons = BY_TRACK.get(track['id'], [])
    modules = [lessons[i:i + 5] for i in range(0, len(lessons), 5)]
    others = [t for t in TRACKS if t['id'] != track['id']]

    mod_html = []
    for mi, mod in enumerate(modules, 1):
        items = []
        for li, l in enumerate(mod, 1):
            n = (mi - 1) * 5 + li
            items.append(
                '        <li class="lesson-row" id="read-%s">'
                '<span class="lesson-num">%02d</span>'
                '<a class="lesson-link" href="/learn/%s/lesson-%d">%s</a>'
                '<span class="lesson-lang">%s</span></li>' % (esc(l['id']), n, esc(track['id']), n, esc(l['title']), esc(LANG_LABEL.get(l['lang'], l['lang']))))
        mod_html.append('      <section class="module-card">\n'
                        '        <h3 class="module-title">Module %d <span class="muted small">&#183; lessons %d&#8211;%d</span></h3>\n'
                        '        <ul class="lesson-list">\n%s\n        </ul>\n      </section>' % (mi, (mi - 1) * 5 + 1, (mi - 1) * 5 + len(mod), '\n'.join(items)))

    import json as _json
    json_map = _json.dumps({l['id']: track['id'] for l in lessons})
    body = head(track['name'] + ' course', track['summary'] + ' %d lessons. Sign in to open them.' % len(lessons), SITE + '/learn/' + track['id'])
    body += '''
  <div id="site-nav"></div>
  <main class="container" style="padding:26px 0 40px">
    <nav class="crumbs small muted" aria-label="Breadcrumb"><a class="link" href="/">Home</a> &#8250; <a class="link" href="/learn">Learn</a> &#8250; <span>%s</span></nav>
    <header class="track-hero" style="--dot:%s">
      <div>
        <p class="eyebrow">Learning track</p>
        <h1 style="margin:6px 0">%s</h1>
        <p class="muted" style="max-width:760px;line-height:1.75">%s</p>
        <div class="meta" style="margin-top:12px"><span class="pill %s">%s</span><span class="pill">%d lessons</span><span class="pill">Account required</span></div>
      </div>
      <div class="btn-row" style="flex-direction:column;align-items:flex-start">
        <a class="btn primary" href="/learn/%s/%s.html">Start lesson 1</a>
        <a class="btn ghost" href="/practice">Practice problems</a>
      </div>
    </header>

    <div class="notice" style="margin:16px 0">Signed-in learners only: <strong id="trackProgress">open a lesson to begin</strong>. Marked lessons stay in this browser and are used for your practice certificates.</div>

    <div class="track-cols">
      <div>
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
            <li>Read the lesson, then run its example in the compiler.</li>
            <li>Change the code and run it again to experiment.</li>
            <li>Move to the next lesson; later solve the matching practice problems.</li>
          </ol>
        </div>
      </aside>
    </div>
  </main>
''' % (
        esc(track['name']), esc(track['color']), esc(track['name'] + ' course'), esc(track['summary']),
        esc(str(track['level']).lower()), esc(track['level']), len(lessons),
        esc(track['id']), 'lesson-1',
        '\n\n'.join(mod_html),
        '\n'.join('            <li><a class="link" href="/learn/%s">%s</a></li>' % (esc(t['id']), esc(t['name'])) for t in others)
    )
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
    body = head(lesson['title'], lesson['description'] + ' Learn %s step by step and run the example in your browser.' % track['name'],
                SITE + '/learn/%s/lesson-%d' % (track['id'], number))
    nav = '''    <nav class="crumbs small muted" aria-label="Breadcrumb"><a class="link" href="/">Home</a> &#8250; <a class="link" href="/learn">Learn</a> &#8250; <a class="link" href="/learn/%s">%s</a> &#8250; <span>%s</span></nav>'''
    nav %= (esc(track['id']), esc(track['name']), esc(lesson['title']))
    prev_html = ('<a class="btn" href="/learn/%s/lesson-%d">&#8592; Previous</a>' % (esc(track['id']), number - 1) if prev_lesson else '<span class="btn ghost" aria-disabled="true">&#8592; Previous</span>')
    next_html = ('<a class="btn primary" href="/learn/%s/lesson-%d">Next &#8594;</a>' % (esc(track['id']), number + 1) if next_lesson else '<a class="btn primary" href="/practice">Practice problems</a>')
    body += '''
  <div id="site-nav"></div>
  <main class="container" style="padding:20px 0 40px">
%s
    <header class="lesson-head">
      <p class="eyebrow">%s &#183; lesson %02d of %d</p>
      <h1 style="margin:6px 0">%s</h1>
      <p class="muted" style="max-width:760px;line-height:1.75">%s</p>
      <div class="meta" style="margin-top:12px"><span class="pill">%s</span><span class="pill">Included</span></div>
    </header>
%s
    <section class="lesson-body">
      <h2>Example code</h2>
      <p class="small muted">Read it, then press <strong>Run example</strong> to load the code into the compiler and run it. You can edit the code inside the compiler and run it again.</p>
      <div class="code-panel">
        <div class="code-panel-top"><span class="mono small muted">%s</span><span class="small muted">runs in your browser</span></div>
        <pre class="code-block"><code>%s</code></pre>
      </div>
      <div class="btn-row" style="margin-top:12px">
        <button class="btn primary" id="runExampleBtn" type="button" data-lang="%s" data-lesson="%s">Run example</button>
        <button class="btn" id="markReadBtn" type="button" data-lesson="%s">Mark lesson read</button>
        <span class="status" id="lessonStatus" role="status" aria-live="polite"></span>
      </div>
      <div class="lesson-frame" style="margin-top:14px">
        <iframe id="lessonCompiler" title="CODE SQUARED compiler" src="/playground?lang=%s&only=1&embed=1" style="width:100%%;min-height:520px;border:0;display:block;background:#161a22"></iframe>
      </div>
    </section>

    <nav class="lesson-foot" aria-label="Lesson navigation">
      %s
      <a class="btn ghost" href="/learn/%s">Back to track</a>
      %s
    </nav>
  </main>
''' % (
        nav, esc(track['name']), number, len(BY_TRACK.get(track['id'], [])),
        esc(lesson['title']), esc(lesson['description']), esc(lang), NOCHEM,
        esc(lang), esc(lesson['code']), esc(lesson['lang']), esc(lesson['id']), esc(lesson['id']),
        esc(lesson['lang']), prev_html, esc(track['id']), next_html
    )
    body += '''  %s
  <script src="/js/site.js"></script>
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