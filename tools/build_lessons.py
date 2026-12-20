#!/usr/bin/env python3
"""Generate the learning platform from data/lessons.json.

  python tools/build_lessons.py          # write learn/<track>.html, learn/<track>/<lesson>.html
  python tools/build_lessons.py --check  # fail if generated files are stale

Structure (full tutorial courses; an account is required to open them):

    /learn                       course catalogue (existing learn.html)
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

TRACKS = [
    {
        'id': 'python-basics', 'name': 'Python Basics', 'level': 'Beginner', 'color': '#3b82f6',
        'summary': 'Start programming with Python: variables, input, decisions, loops, functions, collections, files, OOP, and small projects.',
        'about': 'A complete, hands-on introduction to Python for absolute beginners. Every lesson moves from a plain-English concept to syntax, a runnable example, common mistakes, guided exercises and a short quiz so you finish each topic able to write and read real code.',
        'prerequisites': ['No prior programming experience needed', 'A browser (all examples run in the CODE SQUARED compiler)'],
        'outcomes': [
            'Store and convert data with variables, numbers, strings and lists',
            'Control program flow with if/elif/else, while and for loops',
            'Break programs into reusable functions, including recursion and defaults',
            'Work confidently with lists, tuples, dictionaries and sets',
            'Handle errors and solve complete beginner problems such as FizzBuzz',
        ],
        'audience': 'New programmers, students starting a CS course, and career switchers who want a structured Python foundation.',
        'hours': '8-10 hours',
        'modules': [
            ('Getting started', 'Variables, input/output, arithmetic, type conversion and your first complete programs.'),
            ('Control flow', 'Decisions with if/elif/else, while loops, range-based for loops and loop patterns.'),
            ('Text and collections', 'String slicing and methods, lists, comprehensions, tuples, dictionaries and sets.'),
            ('Functions and problem solving', 'Default arguments, recursion, error handling, multi-value input and FizzBuzz.'),
        ],
    },
    {
        'id': 'c', 'name': 'C', 'level': 'Beginner', 'color': '#a8b9cc',
        'summary': 'Learn the language behind most systems courses: compilation, data types, control flow, arrays, strings, pointers, structs, and file I/O.',
        'about': 'A ground-up C course that explains how programs are compiled and how memory really works. Lessons build from printf and variables to pointers, structs, dynamic allocation and sorting, with the pitfalls that trip up beginners highlighted throughout.',
        'prerequisites': ['Basic computer literacy', 'No earlier C experience required'],
        'outcomes': [
            'Write, compile and debug complete C programs using printf and scanf',
            'Use conditions, switch, for, while and do-while loops correctly',
            'Work with arrays, strings, functions and recursion',
            'Explain and use pointers, structs and dynamic memory with malloc/free',
            'Implement classic algorithms such as bubble sort in C',
        ],
        'audience': 'Engineering students taking a C programming course and anyone who wants to understand low-level programming fundamentals.',
        'hours': '9-12 hours',
        'modules': [
            ('C fundamentals', 'Structure of a C program, printf, variables, arithmetic and decisions.'),
            ('Control flow and loops', 'switch, for, while and do-while with digit and table exercises.'),
            ('Functions and arrays', 'Returning values, recursion, arrays, strings, 2D arrays and input with fgets.'),
            ('Pointers and memory', 'Swapping through pointers, structs, malloc/free and bubble sort.'),
        ],
    },
    {
        'id': 'cpp', 'name': 'C++', 'level': 'Intermediate', 'color': '#659ad2',
        'summary': 'Object-oriented C++ with the STL: classes, overloading, containers, algorithms, templates, and exception handling.',
        'about': 'A practical C++ course covering modern C++ style: iostream, references, classes, and the Standard Template Library. You will learn when to use vectors, strings, maps and sets, and how standard algorithms remove hand-written loops.',
        'prerequisites': ['Comfortable with basic programming ideas such as variables and loops', 'C experience is helpful but not required'],
        'outcomes': [
            'Read and write modern C++ using cin, cout, string and vector',
            'Use range-based loops, references and functions effectively',
            'Design simple classes and objects with methods and constructors',
            'Solve problems with STL containers: vector, map, set and pairs',
            'Apply std::sort, count, find, recursion and exception handling',
        ],
        'audience': 'Learners who know basic programming and want a fast, structured path into C++ and competitive programming.',
        'hours': '10-12 hours',
        'modules': [
            ('C++ essentials', 'Hello C++, variables, cin/cout, arithmetic and conditionals.'),
            ('Loops, strings and vectors', 'Summing loops, reversing strings, vectors and range-based for loops.'),
            ('Functions and classes', 'Functions, references, classes, objects and sorting with std::sort.'),
            ('STL and advanced topics', 'map, set, pairs, recursive Fibonacci, exceptions and STL algorithms.'),
        ],
    },
    {
        'id': 'java', 'name': 'Java', 'level': 'Intermediate', 'color': '#e76f00',
        'summary': 'Java from classes and objects to collections, generics, streams, exceptions, and small application projects.',
        'about': 'A structured Java course for building real object-oriented programs. Each lesson explains the Java syntax, shows a complete class with a main method, and highlights the details (types, imports, StringBuilder, collections) that matter in practice.',
        'prerequisites': ['Basic programming concepts such as variables and loops', 'No Java experience required'],
        'outcomes': [
            'Write Java programs with classes, methods, variables and arrays',
            'Use conditionals, switch, for and while loops correctly',
            'Manipulate strings with StringBuilder and check palindromes',
            'Use ArrayList, HashMap and HashSet for everyday data handling',
            'Apply inheritance, exceptions and recursion in real programs',
        ],
        'audience': 'Students and developers who want a complete Java fundamentals course aligned with school, university and interview basics.',
        'hours': '10-12 hours',
        'modules': [
            ('Java basics', 'Hello Java, classes and methods, arrays, types and arithmetic.'),
            ('Control flow', 'if/else if, switch, for loops, while loops and methods with parameters.'),
            ('Data handling', 'Array statistics, StringBuilder, palindromes, ArrayList and classes/objects.'),
            ('OOP and collections', 'Inheritance, HashMap, HashSet, try/catch exceptions and recursion.'),
        ],
    },
    {
        'id': 'data-structures', 'name': 'Data Structures', 'level': 'Intermediate', 'color': '#7c8cf8',
        'summary': 'Arrays, stacks, queues, linked lists, trees, heaps, hash tables, and graphs - implemented and executed live.',
        'about': 'An implementation-first data structures course in Python. Every structure is built from scratch or with the standard library, then compared by the operations it supports and its time complexity, so you know not just how it works but when to use it.',
        'prerequisites': ['Python basics: lists, loops, functions and dictionaries', 'Comfort with Big-O notation is helpful'],
        'outcomes': [
            'Implement linked lists, stacks, queues, deques and circular queues',
            'Use hash maps, sets and heaps for efficient lookups and ordering',
            'Traverse trees and graphs with inorder, BFS and DFS',
            'Build a binary search tree, trie and union-find structure',
            'Choose the right data structure based on operation costs',
        ],
        'audience': 'Students preparing for data structures exams and coding interviews, and Python learners ready to go beyond built-in lists.',
        'hours': '12-14 hours',
        'modules': [
            ('Linear structures', 'Arrays, stacks, queues, linked lists and linked-list insertion.'),
            ('Core collections', 'Python lists as stacks, deque queues, dictionaries, sets and deques.'),
            ('Trees and graphs', 'Binary tree traversal, BST insertion, adjacency lists, BFS and DFS.'),
            ('Advanced structures', 'Heaps, tries, union-find, matrices and circular queues.'),
        ],
    },
    {
        'id': 'algorithms', 'name': 'Algorithms', 'level': 'Advanced', 'color': '#f0a020',
        'summary': 'Recursion, sorting, searching, dynamic programming, greedy algorithms, graph algorithms, and complexity analysis.',
        'about': 'A problem-solving algorithms course built around patterns rather than memorisation. You will trace every algorithm on concrete inputs, compare trade-offs, and learn to recognise when a two-pointer, sliding-window, greedy, prefix-sum or dynamic-programming approach applies.',
        'prerequisites': ['Python basics and comfort with lists and loops', 'Basic data structures such as arrays, hash maps and stacks'],
        'outcomes': [
            'Analyse time and space complexity of common algorithms',
            'Implement searching and six classic sorting algorithms',
            'Apply two pointers, sliding window and prefix sums to range problems',
            'Use greedy choice, Kadane\'s algorithm and Euclid\'s GCD correctly',
            'Solve introductory dynamic-programming and number-theory problems',
        ],
        'audience': 'Learners preparing for coding interviews, competitive programming and algorithms courses.',
        'hours': '12-15 hours',
        'modules': [
            ('Searching and recursion', 'Binary search, linear search, recursion and recursive tracing.'),
            ('Sorting algorithms', 'Bubble, selection, insertion, merge, quick and counting sort.'),
            ('Patterns', 'Two pointers, sliding window, prefix sums and Kadane\'s algorithm.'),
            ('Greedy, DP and number theory', 'Memoisation, coin change, Euclid\'s GCD, sieve and climbing stairs.'),
        ],
    },
    {
        'id': 'csharp', 'name': 'C#', 'level': 'Beginner', 'color': '#a179dc',
        'summary': 'Learn C# from first console output to classes, collections, exceptions and a complete gradebook project.',
        'about': 'A complete C# fundamentals course focused on console programs. Each lesson explains the concept, shows a runnable example with expected output, highlights common mistakes and finishes with guided exercises and a quiz.',
        'prerequisites': ['No prior C# experience needed', 'Basic familiarity with variables and loops helps'],
        'outcomes': [
            'Write console programs with Program.Main and Console.WriteLine',
            'Use variables, strings, interpolation, arithmetic and type casting',
            'Control flow with if/else, switch, for, while and do-while loops',
            'Store data in arrays and List<T> collections and sort them',
            'Build classes, inheritance and exception handling and combine them in projects',
        ],
        'audience': 'Beginners and students learning C# for school, Unity fundamentals or .NET development.',
        'hours': '9-11 hours',
        'modules': [
            ('C# fundamentals', 'Hello C#, variables, strings and interpolation, arithmetic, and if/else decisions.'),
            ('Control flow and arrays', 'switch statements, for loops, while loops, do-while loops and arrays.'),
            ('Collections and OOP', 'Lists, foreach loops, classes and methods, constructors, and inheritance.'),
            ('Applied C#', 'Sorting, Sum/Min/Max aggregates, exceptions, menu loops and the gradebook project.'),
        ],
    },
    {
        'id': 'node', 'name': 'Node.js', 'level': 'Beginner', 'color': '#68a063',
        'summary': 'Learn Node.js and modern JavaScript: variables, arrays, objects, modules, async/await, events and file-like data handling.',
        'about': 'A practical Node.js course covering modern JavaScript essentials and the Node programming model. Every lesson runs in the browser sandbox with real shims for modules such as path, fs, os and events.',
        'prerequisites': ['No Node.js experience required', 'No prior JavaScript needed, though helpful'],
        'outcomes': [
            'Write JavaScript for Node.js with variables, functions and arrow functions',
            'Transform data with arrays, objects, map/filter/reduce and JSON',
            'Use classes, destructuring, spread and error handling',
            'Load built-in modules with require and work with path, fs and events',
            'Write asynchronous code with Promises and async/await',
        ],
        'audience': 'Web developers, automation learners and students who want a structured introduction to Node.js and modern JavaScript.',
        'hours': '9-11 hours',
        'modules': [
            ('Node.js basics', 'Hello Node, variables and types, numbers, strings, and arrays with map/filter/reduce.'),
            ('Objects and logic', 'Objects and properties, conditionals, loops, functions, destructuring and spread.'),
            ('Data and modules', 'JSON, classes, error handling, require with built-ins, and async/await.'),
            ('Node.js patterns', 'Events, Map and Set, recursion and closures, fs JSON data and a task report project.'),
        ],
    },
    {
        'id': 'react', 'name': 'React', 'level': 'Intermediate', 'color': '#61dafb',
        'summary': 'Build interactive user interfaces with React 18: components, JSX, state, forms, effects, hooks and a task manager project.',
        'about': 'A hands-on React course for developers who know basic JavaScript. Lessons focus on modern function components and hooks, with live previews rendered directly in the browser compiler.',
        'prerequisites': ['Comfortable with JavaScript variables, arrays, objects and functions', 'Basic HTML familiarity'],
        'outcomes': [
            'Create components and pass data with props and children',
            'Render lists and conditional UI with keys and expressions',
            'Manage state with useState and side effects with useEffect',
            'Build controlled forms, useRef focus and custom hooks',
            'Update arrays and objects immutably and share values with Context',
        ],
        'audience': 'Frontend learners and JavaScript developers moving from DOM scripting to component-based React applications.',
        'hours': '10-12 hours',
        'modules': [
            ('Components and JSX', 'Hello React, props, JSX expressions, conditional rendering, and lists with keys.'),
            ('Interactivity', 'Events, useState, controlled forms, derived list state, and useEffect timers.'),
            ('Hooks and composition', 'useRef, styling, children composition, fragments, and default props.'),
            ('Building applications', 'Immutable arrays and objects, custom hooks, Context, and the task manager project.'),
        ],
    },
    {
        'id': 'jts', 'name': 'JTS GO', 'level': 'Beginner', 'color': '#ffb454',
        'summary': 'Learn CODE SQUARED own JTS GO language: variables, loops, functions, lists, dictionaries, classes, errors and library scrolls.',
        'about': 'A friendly first-language course for JTS GO, the scripting language built into CODE SQUARED. Lessons explain each construct with plain syntax, runnable examples and small projects that run instantly in the browser.',
        'prerequisites': ['No programming experience needed', 'All examples run in the built-in JTS GO runtime'],
        'outcomes': [
            'Print output and store values in variables with strings and numbers',
            'Control flow with if/elif/else, while and for loops',
            'Write functions, recursive functions and list comprehensions',
            'Use lists, dictionaries, classes, inheritance and error handling',
            'Load library scrolls for math, strings and lists and build complete scripts',
        ],
        'audience': 'Absolute beginners who want a gentle first language and anyone curious about the CODE SQUARED JTS GO runtime.',
        'hours': '7-9 hours',
        'modules': [
            ('First steps', 'Hello JTS GO, variables and types, strings and input, arithmetic, and if/elif/else.'),
            ('Loops and functions', 'While loops, for ranges, functions, recursion, and list basics.'),
            ('Collections and OOP', 'List comprehensions, dictionaries, foreach, classes and objects, and inheritance.'),
            ('Libraries and projects', 'Error handling, math, strings and lists scrolls, and the grade report project.'),
        ],
    },

]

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
  .lesson-layout { display:grid; grid-template-columns:minmax(0,1fr) 280px; gap:22px; align-items:start; margin-top:14px; }
  .lesson-aside { position:sticky; top:16px; display:grid; gap:14px; }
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
  @media (max-width: 980px) { .lesson-layout { grid-template-columns:1fr; } .lesson-aside { position:static; } .course-grid { grid-template-columns:1fr; } }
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
  %s
  <meta property="og:title" content="%s - CODE SQUARED">
  <meta property="og:description" content="%s">
  <meta property="og:type" content="article">
  <meta property="og:url" content="%s">
  <meta property="og:site_name" content="CODE SQUARED">
</head>
<body>''' % (esc(title), esc(description), esc(canonical), FONTS, extra_head, esc(title), esc(description), esc(canonical))


FOOTER = ('<footer class="footer"><div class="footer-inner"><span>CODE SQUARED</span><span class="small">'
          '<a class="link" href="/practice">Practice</a> &middot; <a class="link" href="/learn">Learn</a> &middot; '
          '<a class="link" href="/compete">Compete</a> &middot; <a class="link" href="/pricing">Pricing</a> &middot; '
          '<a class="link" href="/about">About</a> &middot; <a class="link" href="/privacy">Privacy</a> &middot; '
          '<a class="link" href="/terms">Terms</a> &middot; <a class="link" href="/contact">Contact</a>'
          '</span></div></footer>')

NOCHEM = ('<noscript><div class="notice" style="margin:12px 0">This lesson page works without JavaScript. '
          'The compiler needs JavaScript to run the examples.</div></noscript>')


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
  <main class="container" style="padding:26px 0 40px">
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

    <div class="notice" style="margin:16px 0">Signed-in learners only: <strong id="trackProgress">open a lesson to begin</strong>. Marked lessons stay in this browser so you can resume the course later.</div>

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
                   '<pre class="code-block syntax-block"><code>%s</code></pre></div></section>' % (esc(lang), esc(syntax)))

    output = lesson.get('output') or ''
    output_html = ''
    if output:
        output_html = ('<div class="output-panel"><div class="output-panel-top"><span class="mono small muted">Output</span><span class="small muted">expected result</span></div>'
                       '<pre>%s</pre></div>' % esc(output))

    explanation = lesson.get('explanation') or ''
    example_html = '''<section class="lesson-section" id="example">
      <h2>Example</h2>
      <p class="small muted">Read the code and predict the output, then press <strong>Run example</strong> to execute it in the compiler. Edit the code and run it again to experiment.</p>
      <div class="example-grid">
        <div class="code-panel">
          <div class="code-panel-top"><span class="mono small muted">%s</span><span class="small muted">runs in your browser</span></div>
          <pre class="code-block example-code"><code>%s</code></pre>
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
        <iframe id="lessonCompiler" title="CODE SQUARED compiler" src="/playground?lang=%s&only=1&embed=1" style="width:100%%;min-height:520px;border:0;display:block;background:#161a22"></iframe>
      </div>
    </section>''' % (
        esc(lang), esc(lesson['code']), output_html,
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
            ('<details><summary>Show solution</summary><pre><code>%s</code></pre></details>' % esc(ex.get('solution', ''))) if ex.get('solution') else ''))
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
                '            <button type="button" class="quiz-opt" data-i="%d">%s. %s</button>' % (oi, chr(65 + oi), esc(o))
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
  <main class="container" style="padding:20px 0 40px">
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
        nav, esc(track['name']), number, total, esc(lesson['title']), esc(summary), esc(track['level']), esc(track['hours']), esc(lang), NOCHEM,
        inline(summary), obj_html,
        '\n'.join(sections_html), syntax_html, example_html, exercises_html, key_html, pit_html, quiz_html,
        toc_html, esc(track['name']), number, total, esc(lang), esc(track['id']),
        prev_html, esc(track['id']), next_html)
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
