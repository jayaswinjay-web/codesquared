#!/usr/bin/env python3
"""Generate pricing.html from data/plans.json (single source of truth).

  python tools/build_pricing.py          # write pricing.html
  python tools/build_pricing.py --check  # fail if pricing.html is stale

Cards, the comparison table, the FAQ and the meta description all come from
data/plans.json, so a feature cannot be 'Included' in one place and
'Not included' in another. Excluded features are written out as 'Not included'.

Pricing structure (honest, no online checkout):
  * Free            - everything needed to start, with an account
  * Single User     - per person, per month
  * Student (India) - regional offer for verified students in India
  * Institution     - bulk educational institutions, per student per month
      - 100 students: INR 150 / USD 2 per student per month
      - 300 students: INR  50 / USD 1 per student per month
  * Enterprise      - academies and profitable institutions: contact us
"""
import json, os, sys, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHECK = '--check' in sys.argv
with open(os.path.join(ROOT, 'data', 'plans.json'), encoding='utf-8') as f:
    DATA = json.load(f)


def _load(name):
    with open(os.path.join(ROOT, 'data', name), encoding='utf-8') as f:
        return json.load(f)


PROBLEMS = _load('problems.json')
LESSONS = _load('lessons.json')
TRACKS = _load('tracks.json')
LANGUAGES = _load('languages.json')
COUNTS = {
    'lang_count': len(LANGUAGES),
    'problem_count': len(PROBLEMS),
    'lesson_count': len(LESSONS),
    'track_count': len(TRACKS),
}


def render_tokens(text):
    s = str(text if text is not None else '')
    for key, value in COUNTS.items():
        s = s.replace('{' + key + '}', str(value))
    return s


PLANS = {p['id']: p for p in DATA['plans']}
INSTITUTIONS = {p['id']: p for p in DATA['institutions']}
PERSONAL_ORDER = ['free', 'single_user', 'student_india']
INSTITUTION_ORDER = ['institution_100', 'institution_300', 'enterprise']
ALL_ORDER = PERSONAL_ORDER + INSTITUTION_ORDER
PLAN_LABELS = {
    'free': 'Free', 'single_user': 'Single User', 'student_india': 'Student (India)',
    'institution_100': 'Institution 100', 'institution_300': 'Institution 300', 'enterprise': 'Enterprise'
}

FONT_LINK = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n'
             '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
             '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">')
FOOTER = ('<footer class="footer"><div class="footer-inner"><span>CODE SQUARED</span>'
          '<span class="small"><a class="link" href="/practice">Practice</a> &middot; '
          '<a class="link" href="/learn">Learn</a> &middot; <a class="link" href="/compete">Compete</a> &middot; '
          '<a class="link" href="/pricing">Pricing</a> &middot; <a class="link" href="/about">About</a> &middot; '
          '<a class="link" href="/privacy">Privacy</a> &middot; <a class="link" href="/terms">Terms</a> &middot; '
          '<a class="link" href="/contact">Contact</a></span></div></footer>')

PLAN_REQUEST_VALUE = {p: ('enterprise' if p == 'enterprise' else 'institution') for p in INSTITUTION_ORDER}


def esc(s):
    return html.escape(str(s if s is not None else ''), quote=True)


def is_included(value):
    return value not in ('Not included', '&#8212;', '', '-', 'None')


def plan_features(plan_id):
    items = []
    for row in DATA['matrix']:
        if not row.get('card'):
            continue
        value = row.get(plan_id, 'Not included')
        feature = render_tokens(row['feature'])
        if is_included(value):
            text = feature if value in ('Included',) else '%s: %s' % (feature, render_tokens(value))
            items.append('          <li><span class="feat-yes" aria-hidden="true">&#10003;</span> %s</li>' % esc(text))
        else:
            items.append('          <li class="no-feature"><span class="feat-no" aria-hidden="true">&#10007;</span> Not included: %s</li>' % esc(feature))
    return '\n'.join(items)


def institution_features(plan_id):
    items = []
    for row in DATA['matrix']:
        if not row.get('card'):
            continue
        value = row.get(plan_id, 'Not included')
        feature = render_tokens(row['feature'])
        if is_included(value):
            text = feature if value == 'Included' else '%s: %s' % (feature, render_tokens(value))
            items.append('          <li><span class="feat-yes" aria-hidden="true">&#10003;</span> %s</li>' % esc(text))
        else:
            items.append('          <li class="no-feature"><span class="feat-no" aria-hidden="true">&#10007;</span> Not included: %s</li>' % esc(feature))
    items.append('          <li><span class="feat-yes" aria-hidden="true">&#10003;</span> Everything in Single User</li>')
    return '\n'.join(items)


def compare_rows():
    head = ''.join('<th scope="col">%s</th>' % esc(PLAN_LABELS[p]) for p in ALL_ORDER)
    price_cells = []
    for p in ALL_ORDER:
        plan = PLANS[p] if p in PLANS else INSTITUTIONS[p]
        price_cells.append('<td><strong>%s</strong> <span class="small muted">%s</span></td>' % (
            esc(render_tokens(plan['price'])), esc(render_tokens(plan['period']))))
    price_row = '            <tr><td>Price</td>' + ''.join(price_cells) + '</tr>'
    rows = [price_row]
    for row in DATA['matrix']:
        cells = []
        for p in ALL_ORDER:
            v = render_tokens(row.get(p, 'Not included'))
            cls = 'yes' if is_included(v) else 'no'
            cells.append('<td class="%s">%s</td>' % (cls, esc(v)))
        rows.append('            <tr><td>%s</td>%s</tr>' % (esc(render_tokens(row['feature'])), ''.join(cells)))
    return head, '\n'.join(rows)


def faq_items():
    return '\n'.join(
        '      <details class="faq-item">\n        <summary>%s</summary>\n        <p>%s</p>\n      </details>' % (
            esc(render_tokens(f['q'])), esc(render_tokens(f['a'])))
        for f in DATA['faq']
    )


def card(plan, features, cta, cta_href, ribbon=''):
    return '''      <article class="plan-card%(ribbon_cls)s" id="plan-%(id)s">
        %(ribbon)s
        <h2 class="plan-name">%(name)s</h2>
        <p class="plan-desc">%(tagline)s</p>
        <div class="plan-price"><strong>%(price)s</strong><span>%(period)s</span></div>
        <p class="plan-region">%(region)s</p>
        <ul class="plan-features">
%(features)s
        </ul>
        <div class="plan-actions">
          %(cta)s
        </div>
        <p class="plan-note">%(note)s</p>
      </article>''' % {
        'id': esc(plan['id']), 'name': esc(render_tokens(plan['name'])), 'tagline': esc(render_tokens(plan['tagline'])),
        'price': esc(render_tokens(plan['price'])), 'period': esc(render_tokens(plan['period'])), 'region': esc(render_tokens(plan.get('region', ''))),
        'features': features, 'cta': cta, 'note': esc(render_tokens(plan['note'])),
        'ribbon_cls': ' featured' if plan.get('highlight') else '',
        'ribbon': ('<span class="plan-ribbon">%s</span>' % esc(ribbon)) if ribbon else ''
    }


def build():
    free = PLANS['free']
    single = PLANS['single_user']
    student = PLANS['student_india']
    inst100 = INSTITUTIONS['institution_100']
    inst300 = INSTITUTIONS['institution_300']
    enterprise = INSTITUTIONS['enterprise']

    desc = ('CODE SQUARED pricing: a Free plan for every learner, Single User and a Student offer in India for individuals, '
            'and per-student Institution plans (100 students at INR 150 / USD 2 per student per month, 300 students at INR 50 / USD 1), '
            'with Enterprise pricing discussed on a call. The browser compiler covers %d languages, frameworks and runtimes, '
            'with %d practice problems and %d lessons, plus server-verified test submissions.') % (
                COUNTS['lang_count'], COUNTS['problem_count'], COUNTS['lesson_count'])

    cards = []
    cards.append(card(free, plan_features('free'),
                      '<a class="btn primary" href="/practice">Start practicing</a>', '/practice'))
    cards.append(card(single, plan_features('single_user'),
                      '<a class="btn primary" href="/contact?plan=single_user">Request Single User</a>\n'
                      '          <a class="btn ghost" href="/practice">Explore practice</a>', '/contact',
                      ribbon='Most popular'))
    cards.append(card(student, plan_features('student_india'),
                      '<a class="btn primary" href="/contact?plan=student_india">Request Student (India) plan</a>', '/contact'))

    inst_cards = []
    inst_cards.append(card(inst100, institution_features('institution_100'),
                           '<button type="button" class="btn primary" data-request="institution_100" data-batch="100 students">Request for 100 students</button>\n'
                           '          <a class="btn ghost" href="/contact">Talk to us</a>', ''))
    inst_cards.append(card(inst300, institution_features('institution_300'),
                           '<button type="button" class="btn primary" data-request="institution_300" data-batch="300 students">Request for 300 students</button>\n'
                           '          <a class="btn ghost" href="/contact">Talk to us</a>', ''))
    inst_cards.append(card(enterprise, institution_features('enterprise'),
                           '<a class="btn primary" href="/contact?plan=enterprise">Contact us</a>\n'
                           '          <button type="button" class="btn ghost" data-request="enterprise">Request a call</button>', ''))

    compare_head, compare_body = compare_rows()

    return '''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pricing - CODE SQUARED</title>
  <meta name="description" content="%(desc)s">
  <meta name="color-scheme" content="dark">
  <meta name="theme-color" content="#1a1d23">
  <link rel="canonical" href="https://codesquared.pages.dev/pricing">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="manifest" href="/manifest.webmanifest">
%(fonts)s
  <link rel="stylesheet" href="/styles.css">
  <link rel="stylesheet" href="/landing.css">
  <link rel="stylesheet" href="/css/site.css">
  <link rel="stylesheet" href="/css/enterprise.css">
  <meta property="og:title" content="Pricing - CODE SQUARED">
  <meta property="og:description" content="%(desc)s">
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://codesquared.pages.dev/pricing">
  <meta property="og:site_name" content="CODE SQUARED">
  <meta property="og:image" content="https://codesquared.pages.dev/og-image.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="CODE SQUARED - learn, practice, compile">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Pricing - CODE SQUARED">
  <meta name="twitter:description" content="%(desc)s">
  <style>
    .plan-region { margin: 0 0 10px; font-size: 12.5px; color: var(--muted); }
    .plan-grid.four { grid-template-columns: repeat(3, minmax(0,1fr)); }
    @media (max-width: 1080px) { .plan-grid.four { grid-template-columns: repeat(2, minmax(0,1fr)); } }
    @media (max-width: 720px) { .plan-grid.four { grid-template-columns: 1fr; } }
    .plan-features .feat-yes { color:#7ee787; margin-right:6px; }
    .plan-features .no-feature { color:var(--muted); }
    .plan-features .feat-no { color:#ef6a6a; margin-right:6px; }
    .pricing-section-title { font-size: 22px; margin: 34px 0 4px; }
    .pricing-section-sub { color: var(--muted); margin: 0 0 16px; }
  </style>
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header landing-header">
    <a class="brand" href="/" aria-label="CODE SQUARED home">
      <span class="brand-lockup">
        <img class="brand-mark" src="/favicon.svg" alt="" width="38" height="38" aria-hidden="true">
        <span class="brand-text"><span class="brand-line-1">CODE SQUARED</span></span>
      </span>
    </a>
    <nav class="landing-nav" aria-label="Primary">
      <a href="/practice">Practice</a>
      <a href="/learn">Learn</a>
      <a href="/compete">Compete</a>
      <a href="/">Home</a>
      <a href="/contact">Contact</a>
      <a href="/login">Sign in</a>
      <a class="btn-primary-link" href="/practice">Start practicing</a>
    </nav>
  </header>

  <main id="main" class="container" style="padding-top:26px;padding-bottom:40px">
    <section class="page-hero">
      <p class="eyebrow">Pricing</p>
      <h1 style="margin:8px 0">Free to learn. Fair for institutions.</h1>
      <p class="muted" style="max-width:820px;line-height:1.75">Every learner gets the browser compiler for %(lang_count)d languages, frameworks and runtimes, all %(problem_count)d problems, %(lesson_count)d lessons across %(track_count)d courses, and server-verified test submissions. Create an account to open lessons and practice; paid plans add institutional classrooms and enterprise controls. Prices are in Indian rupees with a US dollar equivalent; billing is arranged after a request is approved, with no online card checkout on this site.</p>
    </section>

    <div id="planNotice" class="alert info" role="status" hidden></div>

    <h2 class="pricing-section-title" id="individuals">For individuals</h2>
    <p class="pricing-section-sub">Create an account to open lessons, practice problems and verified submissions. Progress and credentials stay linked to your account.</p>
    <section class="plan-grid four" aria-label="Individual plans">
%(cards)s
    </section>

    <h2 class="pricing-section-title" id="institutions">For institutions and academies</h2>
    <p class="pricing-section-sub">Per-student pricing for bulk educational institutions. Academies and profitable educational institutions are quoted on a call.</p>
    <section class="plan-grid four" aria-label="Institution plans">
%(inst_cards)s
    </section>

    <section class="card" id="requestSection" style="margin-top:24px" aria-labelledby="requestTitle">
      <div class="console-card-head">
        <div>
          <h2 id="requestTitle" style="margin:0;font-size:20px">Request a plan</h2>
          <p id="requestIntro">Requests are reviewed by an administrator. Nothing is charged automatically on this site, and no payment is taken here. For Single User, the India student offer, or a call, <a class="link" href="/contact">contact us</a> instead.</p>
        </div>
      </div>

      <div id="requestSignin" hidden>
        <div class="alert info">Sign in first so the request is linked to your account. After approval, an individual request creates the institution and makes you its organization admin.</div>
        <a class="btn primary" id="requestSigninLink" href="/login?next=/pricing">Sign in to request a plan</a>
      </div>

      <div id="requestBlocked" class="alert warn" hidden></div>

      <form id="requestForm" hidden novalidate>
        <div class="form-grid">
          <div class="field">
            <label for="reqPlan">Plan</label>
            <select id="reqPlan" name="plan" required>
              <option value="institution_100">Institution &mdash; 100 students (&#8377;150 / $2 per student / month)</option>
              <option value="institution_300">Institution &mdash; 300 students (&#8377;50 / $1 per student / month)</option>
              <option value="enterprise">Enterprise &mdash; contact us</option>
            </select>
            <span class="hint" id="reqPlanHint">Institution requests create a new institution with the matching seat count once approved.</span>
          </div>
          <div class="field">
            <label for="reqOrg">Organization name</label>
            <input id="reqOrg" name="organizationName" type="text" maxlength="80" placeholder="e.g. Northside Coding Academy" autocomplete="organization">
            <span class="hint" id="reqOrgHint">Shown to the administrator reviewing your request.</span>
          </div>
          <div class="field span-all">
            <label for="reqNote">Note (batch size, students, SSO needs)</label>
            <textarea id="reqNote" name="note" maxlength="500" placeholder="Expected number of students, classes, or SSO requirements."></textarea>
          </div>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn primary" id="reqSubmitBtn">Submit plan request</button>
          <span class="status" id="reqMsg" role="status" aria-live="polite"></span>
        </div>
      </form>
    </section>

    <section class="compare-wrap" id="compare" aria-labelledby="compareTitle" style="margin-top:24px">
      <div class="section-head" style="margin-bottom:10px">
        <h2 id="compareTitle" style="margin:0;font-size:20px">Compare plans</h2>
      </div>
      <div class="table-wrap table-scroll" tabindex="0" role="region" aria-label="Plan comparison">
        <table class="compare-table">
          <thead>
            <tr><th scope="col">Feature</th>%(compare_head)s</tr>
          </thead>
          <tbody>
%(compare_rows)s
          </tbody>
        </table>
      </div>
    </section>

    <section class="pricing-details">
      <div class="card">
        <h3>How billing works here</h3>
        <p>There is no online checkout on this site. You request a plan, an administrator reviews it, and billing is arranged directly &mdash; UPI or bank transfer in India, invoice for institutions, and international equivalents elsewhere. No card details are collected or stored by CODE SQUARED, and nothing renews automatically.</p>
        <ul>
          <li>The Free plan includes the compiler, all %(problem_count)d problems, %(lesson_count)d lessons across %(track_count)d courses, and daily and weekly contests with an account.</li>
          <li>Plan features stay off until an administrator approves the request.</li>
          <li>Invitation links are shared by admins; this site does not send email.</li>
        </ul>
      </div>
      <div class="card">
        <h3>For teachers and admins</h3>
        <p>Once an institution is active, its organization admin invites teachers and students with single-use links and reviews institution audit events. Teachers get class join codes, rosters, and assignments built from the %(problem_count)d practice problems.</p>
        <p>Enterprise adds single sign-on for supported providers, optional SSO-only enforcement, and domain auto-join. Sign-on options appear on the sign-in page when enabled for your organization.</p>
        <div class="quick-links">
          <a class="btn small" href="/login">Sign in</a>
          <a class="btn small" href="/contact">Contact us</a>
          <a class="btn small" href="/practice">Start practicing</a>
        </div>
      </div>
    </section>

    <section class="pricing-faq" aria-labelledby="pricingFaqTitle">
      <h2 id="pricingFaqTitle" style="font-size:20px;margin:26px 0 10px">Pricing FAQ</h2>
%(faq)s
    </section>
  </main>

%(footer)s
  <script src="/js/site.js"></script>
  <script src="/js/auth.js"></script>
  <script src="/js/pricing.js"></script>
</body>
</html>
''' % {
        'desc': esc(desc), 'fonts': FONT_LINK,
        'cards': '\n'.join(cards), 'inst_cards': '\n'.join(inst_cards),
        'compare_head': compare_head, 'compare_rows': compare_body,
        'faq': faq_items(), 'footer': FOOTER,
        'lang_count': COUNTS['lang_count'], 'problem_count': COUNTS['problem_count'],
        'lesson_count': COUNTS['lesson_count'], 'track_count': COUNTS['track_count']
    }


def build_api_plans():
    items = []
    for plan_id in ALL_ORDER:
        plan = PLANS.get(plan_id) or INSTITUTIONS[plan_id]
        features = []
        for row in DATA['matrix']:
            if not row.get('card'):
                continue
            value = row.get(plan_id, 'Not included')
            if not is_included(value):
                continue
            feature = render_tokens(row['feature'])
            features.append(feature if value == 'Included' else '%s: %s' % (feature, render_tokens(value)))
        items.append({
            'id': plan_id,
            'name': render_tokens(plan['name']),
            'price': render_tokens(plan['price']),
            'period': render_tokens(plan['period']),
            'tagline': render_tokens(plan['tagline']),
            'features': features,
        })
    return ('// Generated by tools/build_pricing.py from data/plans.json. Do not edit by hand.\n'
            'export const PLANS = ' + json.dumps(items, ensure_ascii=False, indent=2) + ';\n')


GENERATED_API_PATH = os.path.join('functions', 'api', '_plans.generated.js')


def main():
    content = build()
    api_content = build_api_plans()
    path = os.path.join(ROOT, 'pricing.html')
    api_path = os.path.join(ROOT, GENERATED_API_PATH)
    if CHECK:
        with open(path, encoding='utf-8') as f:
            existing = f.read()
        if existing != content:
            raise SystemExit('STALE pricing.html - run tools/build_pricing.py')
        if not os.path.exists(api_path) or open(api_path, encoding='utf-8').read() != api_content:
            raise SystemExit('STALE %s - run tools/build_pricing.py' % GENERATED_API_PATH.replace(os.sep, '/'))
        print('build_pricing: pricing.html and API plan data match data/plans.json')
        return
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(content)
    with open(api_path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(api_content)
    print('build_pricing: wrote pricing.html and %s' % GENERATED_API_PATH.replace(os.sep, '/'))


if __name__ == '__main__':
    main()