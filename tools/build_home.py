#!/usr/bin/env python3
"""Regenerate the data-driven parts of index.html and learn.html from the data sources.

  python tools/build_home.py          # update index.html and learn.html in place
  python tools/build_home.py --check  # fail if either page is stale

Counts, meta copy, hero stats, the language grid, the learning-track grid and
the pricing preview all derive from data/problems.json, data/lessons.json,
data/tracks.json, data/languages.json and data/plans.json. Build blocks in the
HTML are delimited by build comments, and inline count tokens by elements
carrying a data-build attribute.
"""
import html
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHECK = '--check' in sys.argv


def load(name):
    with open(os.path.join(ROOT, 'data', name), encoding='utf-8') as f:
        return json.load(f)


PROBLEMS = load('problems.json')
LESSONS = load('lessons.json')
TRACKS = load('tracks.json')
LANGUAGES = load('languages.json')
PLANS_DATA = load('plans.json')

PLANS = {p['id']: p for p in PLANS_DATA['plans']}
INSTITUTIONS = {p['id']: p for p in PLANS_DATA['institutions']}

LEVEL_CLASS = {'Beginner': 'easy', 'Intermediate': 'medium', 'Advanced': 'hard'}
LANG_COLORS = {
    'python': '#3b82f6', 'c': '#a8b9cc', 'cpp': '#659ad2', 'java': '#e76f00',
    'csharp': '#9b4f96', 'node': '#7cb701', 'react': '#61dafb', 'jts': '#f0a020',
    'go': '#00add8', 'rust': '#dea584', 'typescript': '#3178c6', 'php': '#777bb4',
    'kotlin': '#a97bff', 'r': '#276dc3', 'scala': '#dc322f', 'sql': '#e38c00',
    'oracle': '#c74634', 'angular': '#dd0031', 'pypy': '#4b8bbe'
}
TRACK_ICON = {
    'python-basics': 'Py', 'c': 'C', 'cpp': 'C++', 'java': 'Jv',
    'data-structures': 'DS', 'algorithms': 'Al', 'csharp': 'C#',
    'node': 'JS', 'react': 'Re', 'jts': 'JG'
}


def esc(s):
    return html.escape(str(s if s is not None else ''), quote=True)


def join_words(items):
    items = [str(x) for x in items if str(x)]
    if not items:
        return ''
    if len(items) == 1:
        return items[0]
    return ', '.join(items[:-1]) + ', and ' + items[-1]


LESSONS_PER_TRACK = {}
for _l in LESSONS:
    LESSONS_PER_TRACK[_l['track']] = LESSONS_PER_TRACK.get(_l['track'], 0) + 1

COUNTS = {
    'problems': len(PROBLEMS),
    'lessons': len(LESSONS),
    'tracks': len(TRACKS),
    'languages': len(LANGUAGES),
}
TRACKS_LESSON_COUNTS = sorted(set(LESSONS_PER_TRACK.get(t['id'], 0) for t in TRACKS))
LESSONS_PER_TRACK_LABEL = (str(TRACKS_LESSON_COUNTS[0]) if len(TRACKS_LESSON_COUNTS) == 1
                           else '%d-%d' % (min(TRACKS_LESSON_COUNTS), max(TRACKS_LESSON_COUNTS)))
LANG_LABELS = [l['label'] for l in LANGUAGES]
TRACK_LABELS = [t['name'] for t in TRACKS]
KIND_LABELS = {'framework': 'Framework', 'runtime': 'Runtime'}

TOKEN_VALUES = {
    '{lang_count}': str(COUNTS['languages']),
    '{problem_count}': str(COUNTS['problems']),
    '{lesson_count}': str(COUNTS['lessons']),
    '{track_count}': str(COUNTS['tracks']),
}


def render_tokens(text):
    s = str(text if text is not None else '')
    for key, value in TOKEN_VALUES.items():
        s = s.replace(key, value)
    return s


# ---------------------------------------------------------------- index.html
def render_meta():
    desc = ('CODE SQUARED is a coding practice and learning management platform: %d original problems, '
            '%d full lessons across %d courses, cohorts, awards, verifiable certificates, and a browser '
            'compiler covering %d languages, frameworks and runtimes.') % (
                COUNTS['problems'], COUNTS['lessons'], COUNTS['tracks'], COUNTS['languages'])
    return '  <meta name="description" content="%s">' % esc(desc)


def render_og_description():
    desc = ('Coding practice and learning management: %d problems, %d full lessons across %d courses, '
            'cohorts, awards, verifiable certificates, and a browser compiler covering %d languages, '
            'frameworks and runtimes.') % (
                COUNTS['problems'], COUNTS['lessons'], COUNTS['tracks'], COUNTS['languages'])
    return '  <meta property="og:description" content="%s">' % esc(desc)


def render_hero_kicker():
    return 'Learning management &middot; Assessment-style practice &middot; %d languages, frameworks and runtimes' % COUNTS['languages']


def render_hero_sub():
    return ('CODE SQUARED is a complete coding workspace for learners and institutions: %d original problems, '
            '%d full lessons across %d courses, cohorts, honors, verifiable certificates, and a browser '
            'compiler covering %d languages, frameworks and runtimes.') % (
                COUNTS['problems'], COUNTS['lessons'], COUNTS['tracks'], COUNTS['languages'])


def render_hero_stats():
    stats = [
        (COUNTS['problems'], 'Original problems, Beginner to Expert'),
        (COUNTS['lessons'], 'Full lessons across %d courses' % COUNTS['tracks']),
        (COUNTS['languages'], 'Languages, frameworks and runtimes in the browser'),
        (COUNTS['tracks'], 'Structured learning tracks for every learner'),
    ]
    rows = '\n'.join(
        '          <div class="hero-stat">\n            <dt>%d</dt>\n            <dd>%s</dd>\n          </div>' % (n, esc(label))
        for n, label in stats
    )
    return '<dl class="hero-stats" aria-label="CODE SQUARED at a glance">\n%s\n        </dl>' % rows


def render_pillar_problems():
    return ('Work through %d original problems from Beginner to Expert. Search by title or topic, and '
            'filter by difficulty, language, or status.') % COUNTS['problems']


def render_tracks_summary():
    return ('%d full lessons across %d courses: %s &mdash; %s lessons per course with exercises and quizzes.') % (
        COUNTS['lessons'], COUNTS['tracks'], esc(join_words(TRACK_LABELS)), esc(LESSONS_PER_TRACK_LABEL))


def render_languages_heading():
    return '%d languages, frameworks and runtimes, one workspace' % COUNTS['languages']


def render_languages_sub():
    return ('Everything runs in your browser without an account, with a terminal that can accept input '
            'while the program runs. Lessons, practice records and streaks are stored on your free account.')


def render_languages():
    cards = []
    for l in LANGUAGES:
        color = LANG_COLORS.get(l['key'], '#7c8cf8')
        meta = l.get('runtime') or ''
        if l.get('kind') in KIND_LABELS:
            meta = '%s &middot; %s' % (KIND_LABELS[l['kind']], meta)
        cards.append(
            '        <a class="lang-card" href="%s" rel="noopener" aria-label="Open %s editor">\n'
            '          <div class="lang-card-top"><span class="lang-card-dot" style="--dot:%s"></span><strong>%s</strong><span class="lang-meta">%s</span></div>\n'
            '          <p>%s</p>\n'
            '          <span class="lang-cta">Open editor &rarr;</span>\n'
            '        </a>' % (esc(l['editor']), esc(l['label']), esc(color), esc(l['label']), esc(meta), esc(l.get('blurb', '')))
        )
    return '<div class="lang-grid">\n%s\n      </div>' % '\n'.join(cards)


def render_tracks_sub():
    return ('%d structured tracks, %s lessons each. Open a track to see its syllabus and start with lesson 1.') % (
        COUNTS['tracks'], LESSONS_PER_TRACK_LABEL)


def render_tracks():
    cards = []
    for t in TRACKS:
        n = LESSONS_PER_TRACK.get(t['id'], 0)
        level_cls = LEVEL_CLASS.get(t.get('level', ''), 'medium')
        cards.append(
            '        <a class="track-card" data-track="%s" href="/learn/%s" aria-label="Open %s track">\n'
            '          <div class="track-top"><span class="track-dot" style="--dot:%s"></span><h3>%s</h3></div>\n'
            '          <p>%s</p>\n'
            '          <div class="track-meta"><span class="pill %s">%s</span><span class="pill">%d lessons</span></div>\n'
            '          <span class="track-cta">Start track &rarr;</span>\n'
            '        </a>' % (esc(t['id']), esc(t['id']), esc(t['name']), esc(t.get('color', '#7c8cf8')), esc(t['name']),
                             esc(t.get('summary', '')), level_cls, esc(t.get('level', '')), n)
        )
    return '<div class="track-grid">\n%s\n      </div>' % '\n'.join(cards)


def render_pricing():
    free, single, student = PLANS['free'], PLANS['single_user'], PLANS['student_india']
    inst100, inst300, enterprise = INSTITUTIONS['institution_100'], INSTITUTIONS['institution_300'], INSTITUTIONS['enterprise']
    cards = [
        '        <div class="price-card">\n'
        '          <div class="price-name">%s</div>\n'
        '          <div class="price-amount">%s</div>\n'
        '          <p>%s</p>\n'
        '          <a class="btn primary" href="/practice">Start practicing</a>\n'
        '        </div>' % (esc(free['name']), esc(free['price']), esc(render_tokens(free['tagline']))),
        '        <div class="price-card">\n'
        '          <div class="price-name">%s</div>\n'
        '          <div class="price-amount">%s <span>/ %s</span></div>\n'
        '          <p>%s</p>\n'
        '          <a class="btn" href="/contact?plan=single_user">Request plan</a>\n'
        '        </div>' % (esc(single['name']), esc(single['price']), esc(single['period']), esc(render_tokens(single['tagline']))),
        '        <div class="price-card">\n'
        '          <div class="price-name">%s</div>\n'
        '          <div class="price-amount">%s <span>/ %s</span></div>\n'
        '          <p>%s</p>\n'
        '          <a class="btn" href="/contact?plan=student_india">Request with student ID</a>\n'
        '        </div>' % (esc(student['name']), esc(student['price']), esc(student['period']), esc(render_tokens(student['tagline']))),
        '        <div class="price-card">\n'
        '          <div class="price-name">Institution</div>\n'
        '          <div class="price-amount">%s <span>/ %s</span></div>\n'
        '          <p>%s %s per student for the larger institution plan.</p>\n'
        '          <a class="btn" href="/pricing#institutions">Institution plans</a>\n'
        '        </div>' % (esc(inst100['price']), esc(inst100['period']), esc(render_tokens(inst100['tagline'])), esc(inst300['price'])),
        '        <div class="price-card">\n'
        '          <div class="price-name">%s</div>\n'
        '          <div class="price-amount">%s</div>\n'
        '          <p>%s</p>\n'
        '          <a class="btn" href="/contact?plan=enterprise">Contact us</a>\n'
        '        </div>' % (esc(enterprise['name'].split(' — ')[0]), esc(enterprise['price']), esc(render_tokens(enterprise['tagline']))),
        '        <div class="price-card price-card-note">\n'
        '          <div class="price-name">How billing works</div>\n'
        '          <p>You request a plan, an administrator reviews it, and billing is arranged directly (UPI, bank transfer, or invoice).</p>\n'
        '          <a class="btn ghost" href="/pricing">Full pricing and comparison</a>\n'
        '        </div>'
    ]
    return '\n'.join(cards)


def render_cta_copy():
    return ('%d problems, %d lessons, %d languages, frameworks and runtimes, cohorts and verifiable '
            'credentials in one workspace.') % (
                COUNTS['problems'], COUNTS['lessons'], COUNTS['languages'])


INDEX_BUILDERS = {
    'meta': render_meta,
    'og-description': render_og_description,
    'hero-kicker': render_hero_kicker,
    'hero-sub': render_hero_sub,
    'hero-stats': render_hero_stats,
    'pillar-problems': render_pillar_problems,
    'tracks-summary': render_tracks_summary,
    'languages-heading': render_languages_heading,
    'languages-sub': render_languages_sub,
    'languages': render_languages,
    'tracks-sub': render_tracks_sub,
    'tracks': render_tracks,
    'pricing': render_pricing,
    'cta-copy': render_cta_copy,
}


# ---------------------------------------------------------------- learn.html
def render_learn_meta():
    desc = ('CODE SQUARED Learn: %d full lessons across %d structured tracks (%s). Read explanations, '
            'run examples in the browser compiler, and track progress on your account.') % (
                COUNTS['lessons'], COUNTS['tracks'], join_words(TRACK_LABELS))
    return '  <meta name="description" content="%s">' % esc(desc)


def render_learn_og_description():
    desc = ('Learn programming with %d full lessons across %d structured tracks on CODE SQUARED. '
            'Runnable examples, exercises and quizzes in every lesson.') % (
                COUNTS['lessons'], COUNTS['tracks'])
    return '  <meta property="og:description" content="%s">' % esc(desc)


def render_learn_hero_copy():
    return ('%d complete, end-to-end courses with the depth of a reference site: plain-English explanations, '
            'syntax, runnable examples with expected output, common-mistake fixes, guided exercises and a '
            'quick quiz in every lesson.') % COUNTS['tracks']


def render_learn_stats():
    stats = [
        (COUNTS['lessons'], 'Full lessons'),
        (COUNTS['lessons'] * 2, 'Exercises &amp; quiz sets'),
        (COUNTS['tracks'], 'Structured courses'),
    ]
    return '\n'.join(
        '        <div class="stat"><div class="num">%d</div><div class="label">%s</div></div>' % (n, label)
        for n, label in stats
    )


def render_learn_tracks_sub():
    return ('Pick a course. Each one has %s complete lessons covering every core topic from first steps to '
            'confident problem solving, with examples, exercises and quizzes.') % LESSONS_PER_TRACK_LABEL


def render_learn_tracks():
    cards = []
    for t in TRACKS:
        n = LESSONS_PER_TRACK.get(t['id'], 0)
        icon = TRACK_ICON.get(t['id'], esc(t['name'][:2]))
        cards.append(
            '        <article class="track-card" data-track="%s">\n'
            '          <div class="track-top"><div class="track-icon" style="color:%s">%s</div><span class="track-count">%d lessons</span></div>\n'
            '          <h3>%s</h3>\n'
            '          <p>%s</p>\n'
            '          <div class="track-meta"><a class="btn" href="/learn/%s" aria-label="Open %s course overview">Course overview</a>'
            '<a class="btn primary" href="/learn/%s/lesson-1" aria-label="Start %s lesson 1">Start lesson 1</a></div>\n'
            '        </article>' % (
                esc(t['id']), esc(t.get('color', '#7c8cf8')), esc(icon), n,
                esc(t['name']), esc(t.get('summary', '')), esc(t['id']), esc(t['name']), esc(t['id']), esc(t['name'])
            )
        )
    return '<div class="tracks">\n%s\n      </div>' % '\n'.join(cards)


def render_learn_tracknames():
    lines = ['      var trackNames = {']
    for i, t in enumerate(TRACKS):
        comma = ',' if i < len(TRACKS) - 1 else ''
        lines.append("        '%s': '%s'%s" % (t['id'], t['name'].replace("'", "\\'"), comma))
    lines.append('      };')
    lines.append('      var trackSizes = {')
    for i, t in enumerate(TRACKS):
        comma = ',' if i < len(TRACKS) - 1 else ''
        lines.append("        '%s': %d%s" % (t['id'], LESSONS_PER_TRACK.get(t['id'], 0), comma))
    lines.append('      };')
    return '\n'.join(lines)


LEARN_BUILDERS = {
    'learn-meta': render_learn_meta,
    'learn-og-description': render_learn_og_description,
    'learn-hero-copy': render_learn_hero_copy,
    'learn-stats': render_learn_stats,
    'learn-tracks-sub': render_learn_tracks_sub,
    'learn-tracks': render_learn_tracks,
    'learn-tracknames': render_learn_tracknames,
}

PLAYGROUND_ICON = {
    'python': 'Py', 'c': 'C', 'cpp': 'C++', 'java': 'Jv', 'csharp': 'C#',
    'node': 'JS', 'react': 'Re', 'jts': 'JTS', 'go': 'Go', 'rust': 'Rs',
    'typescript': 'TS', 'php': 'PHP', 'kotlin': 'Kt', 'r': 'R', 'scala': 'Sc',
    'sql': 'SQL', 'oracle': 'ORA', 'angular': 'Ng', 'pypy': 'Py3'
}


def pg_kind_label(lang):
    return KIND_LABELS.get(lang.get('kind') or '', 'Language')


def render_pg_meta():
    desc = ("CODE SQUARED Playground is a browser compiler for %d languages, frameworks and runtimes, "
            "including Python, C, C++, Java, C#, Node.js, React, Go, SQL, and CODE SQUARED's own JTS GO "
            "teaching language (separate from Go). Choose a language, write code, and run it instantly "
            "with terminal and visual output.") % COUNTS['languages']
    return '  <meta name="description" content="%s">' % esc(desc)


def render_pg_og_description():
    desc = ("Choose from %d languages, frameworks and runtimes, including Python, C, C++, Java, C#, "
            "Node.js, React, Go, SQL, and CODE SQUARED's own JTS GO teaching language (separate from Go), "
            "and run code instantly in your browser.") % COUNTS['languages']
    return '  <meta property="og:description" content="%s">' % esc(desc)


def render_pg_pill():
    return '<span class="pill-dot" aria-hidden="true"></span>%d languages, frameworks and runtimes ready' % COUNTS['languages']


def render_pg_lead():
    return ("A fast browser compiler for %d languages, frameworks and runtimes &mdash; including Python, C, C++, "
            "Java, C#, Node.js, React, Go, SQL, and CODE SQUARED's own JTS GO teaching language (separate "
            "from Go). Choose a language, write code, and see output in the terminal &mdash; no setup.") % COUNTS['languages']


def render_pg_languages_sub():
    return ('Open a dedicated compiler for any of the %d languages, frameworks and runtimes. Each editor '
            'loads with a ready-to-run example.') % COUNTS['languages']


def render_pg_languages():
    cards = []
    for l in LANGUAGES:
        color = LANG_COLORS.get(l['key'], '#7c8cf8')
        badge = pg_kind_label(l)
        icon = PLAYGROUND_ICON.get(l['key'], l['label'][:3])
        runtime = l.get('runtime') or ''
        cards.append(
            '          <a class="lang-card" href="/editor?lang=%s&amp;only=1" aria-label="Open %s compiler">\n'
            '            <div class="lang-top"><div class="lang-icon" style="color:%s">%s</div><span class="lang-badge">%s</span></div>\n'
            '            <h4>%s</h4>\n'
            '            <p>%s</p>\n'
            '            <div class="lang-meta"><span class="go">Open compiler</span><span class="sub">%s</span></div>\n'
            '          </a>' % (
                esc(l['key']), esc(l['label']), esc(color), esc(icon), esc(badge),
                esc(l['label']), esc(l.get('blurb', '')), esc(runtime)
            )
        )
    return '<div class="lang-grid">\n%s\n        </div>' % '\n'.join(cards)


PLAYGROUND_BUILDERS = {
    'pg-meta': render_pg_meta,
    'pg-og-description': render_pg_og_description,
    'pg-pill': render_pg_pill,
    'pg-lead': render_pg_lead,
    'pg-languages-sub': render_pg_languages_sub,
    'pg-languages': render_pg_languages,
}

INLINE_VALUES = {
    'count:problems': COUNTS['problems'],
    'count:lessons': COUNTS['lessons'],
    'count:tracks': COUNTS['tracks'],
    'count:languages': COUNTS['languages'],
    'count:exercises': COUNTS['lessons'] * 2,
    'lessons-per-track': LESSONS_PER_TRACK_LABEL,
    'lang-list': join_words(LANG_LABELS),
    'track-list': join_words(TRACK_LABELS),
}


def transform(source, target, builders):
    out = source
    for name, fn in builders.items():
        pattern = re.compile(
            r'(<!-- build:%s -->).*?(<!-- /build:%s -->)' % (re.escape(name), re.escape(name)), re.S)
        out, n = pattern.subn(lambda m, fn=fn: m.group(1) + '\n' + fn() + '\n' + m.group(2), out)
        if n != 1:
            raise SystemExit('build_home: expected exactly one build:%s block in %s, found %d' % (name, target, n))

    def inline(m):
        key = m.group(4)
        if key not in INLINE_VALUES:
            raise SystemExit('build_home: unknown data-build key "%s" in %s' % (key, target))
        return m.group(1) + str(INLINE_VALUES[key]) + m.group(6)

    out = re.sub(r'(<(\w+)([^>]*\bdata-build="([^"]+)"[^>]*)>)(.*?)(</\2>)', inline, out, flags=re.S)
    return out


TARGETS = [
    ('index.html', INDEX_BUILDERS),
    ('learn.html', LEARN_BUILDERS),
    ('playground-site/index.html', PLAYGROUND_BUILDERS),
]


def main():
    outputs = []
    for rel, builders in TARGETS:
        path = os.path.join(ROOT, rel)
        with open(path, encoding='utf-8', newline='') as f:
            existing = f.read()
        content = transform(existing, rel, builders)
        outputs.append((rel, path, existing, content))

    if CHECK:
        stale = [rel for rel, _, existing, content in outputs if existing != content]
        if stale:
            raise SystemExit('STALE %s - run tools/build_home.py' % ', '.join(stale))
        print('build_home: index.html, learn.html and playground-site/index.html match data sources (%d problems, %d lessons, %d tracks, %d languages)' % (
            COUNTS['problems'], COUNTS['lessons'], COUNTS['tracks'], COUNTS['languages']))
        return

    changed = []
    for rel, path, existing, content in outputs:
        if existing != content:
            with open(path, 'w', encoding='utf-8', newline='') as f:
                f.write(content)
            changed.append(rel)
    if changed:
        print('build_home: updated %s (%d problems, %d lessons, %d tracks, %d languages)' % (
            ', '.join(changed), COUNTS['problems'], COUNTS['lessons'], COUNTS['tracks'], COUNTS['languages']))
    else:
        print('build_home: index.html, learn.html and playground-site/index.html already up to date')


if __name__ == '__main__':
    main()
