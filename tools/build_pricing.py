#!/usr/bin/env python3
"""Generate pricing.html from data/plans.json (single source of truth).

  python tools/build_pricing.py          # write pricing.html
  python tools/build_pricing.py --check  # fail if pricing.html is stale

Cards, comparison table, FAQ and meta description are produced from the same
matrix, so a feature cannot be 'Included' in one place and 'Not included' in
another. Excluded features are written out as 'Not included' with an icon.
"""
import json, os, sys, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHECK = '--check' in sys.argv
with open(os.path.join(ROOT, 'data', 'plans.json'), encoding='utf-8') as f:
    DATA = json.load(f)

PLANS = {p['id']: p for p in DATA['plans']}
ORDER = ['single_user', 'institution', 'enterprise']
FONT_LINK = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n'
             '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
             '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">')
FOOTER = ('<footer class="footer"><div class="footer-inner"><span>Code²</span>'
          '<span class="small"><a class="link" href="/practice">Practice</a> · '
          '<a class="link" href="/learn">Learn</a> · <a class="link" href="/compete">Compete</a> · '
          '<a class="link" href="/pricing">Pricing</a> · <a class="link" href="/about">About</a> · '
          '<a class="link" href="/privacy">Privacy</a> · <a class="link" href="/terms">Terms</a> · '
          '<a class="link" href="/contact">Contact</a></span></div></footer>')


def esc(s):
    return html.escape(str(s if s is not None else ''), quote=True)


def is_included(value):
    return value not in ('Not included', '—', '')


def card_features(plan_id):
    items = []
    for row in DATA['matrix']:
        if not row.get('card'):
            continue
        value = row[plan_id]
        if is_included(value):
            text = row['feature'] if value == 'Included' else '%s: %s' % (row['feature'], value)
            items.append('          <li><span class="feat-yes" aria-hidden="true">✓</span> %s</li>' % esc(text))
        else:
            items.append('          <li class="no-feature"><span class="feat-no" aria-hidden="true">✕</span> Not included: %s</li>' % esc(row['feature']))
    if plan_id != 'single_user':
        items.insert(0, '          <li><span class="feat-yes" aria-hidden="true">✓</span> Everything in %s</li>' % esc(PLANS[ORDER[ORDER.index(plan_id) - 1]]['name']))
    return '\n'.join(items)


def compare_rows():
    out = []
    out.append('            <tr><td>Price</td>' + ''.join('<td><strong>%s</strong></td>' % esc(PLANS[p]['price']) if p == 'single_user' else '<td>%s</td>' % esc(PLANS[p]['price'] + (' / student / month (quoted)' if p == 'institution' else '')) for p in ORDER) + '</tr>')
    for row in DATA['matrix']:
        cells = []
        for p in ORDER:
            v = row[p]
            cls = 'yes' if is_included(v) else 'no'
            cells.append('<td class="%s">%s</td>' % (cls, esc(v)))
        out.append('            <tr><td>%s</td>%s</tr>' % (esc(row['feature']), ''.join(cells)))
    return '\n'.join(out)


def faq_items():
    return '\n'.join(
        '      <details class="faq-item">\n        <summary>%s</summary>\n        <p>%s</p>\n      </details>' % (esc(f['q']), esc(f['a']))
        for f in DATA['faq']
    )


def build():
    desc = ('Code Squared pricing: free Single User plan with the browser compiler for Python, C, C++, Java, C#, Node.js, React and JTS GO, '
            'Institution at $4 per student per month (quoted), and custom Enterprise with SSO options.')
    single = PLANS['single_user']
    inst = PLANS['institution']
    ent = PLANS['enterprise']
    return '''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pricing - Code Squared</title>
  <meta name="description" content="%(desc)s">
  <meta name="color-scheme" content="dark">
  <meta name="theme-color" content="#1a1d23">
  <link rel="canonical" href="https://codesquared.pages.dev/pricing">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="manifest" href="/manifest.webmanifest">
%(fonts)s
  <link rel="stylesheet" href="/css/site.css">
  <link rel="stylesheet" href="/css/enterprise.css">
  <meta property="og:title" content="Pricing - Code Squared">
  <meta property="og:description" content="%(desc)s">
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://codesquared.pages.dev/pricing">
  <meta property="og:site_name" content="Code Squared">
  <style>
    .plan-features .feat-yes { color:#7ee787; margin-right:6px; }
    .plan-features .no-feature { color:var(--muted); }
    .plan-features .feat-no { color:#ef6a6a; margin-right:6px; }
  </style>
</head>
<body class="ent-body">
  <div id="site-nav"></div>
  <main class="container ent-container">
    <section class="pricing-hero">
      <p class="eyebrow">Pricing</p>
      <h1>Free to learn. Built for classrooms.</h1>
      <p>Every learner gets the browser compiler for Python, C, C++, Java, C#, Node.js, React, and JTS GO, 200 practice problems, and 120 lessons. Institutions pay only for classroom administration, rosters, and enterprise controls.</p>
    </section>

    <div id="planNotice" class="alert info" role="status" hidden></div>

    <section class="plan-grid" aria-label="Plans">
      <article class="plan-card" id="planSingle">
        <h2 class="plan-name">%(single_name)s</h2>
        <p class="plan-desc">%(single_tagline)s</p>
        <div class="plan-price"><strong>%(single_price)s</strong><span>%(single_period)s</span></div>
        <ul class="plan-features">
%(single_features)s
        </ul>
        <div class="plan-actions">
          <a class="btn primary" id="singleCta" href="/login?mode=register">Create free account</a>
          <a class="btn ghost" href="https://playgroundofcodesquared.pages.dev/" rel="noopener">Open the compiler</a>
        </div>
        <p class="plan-note">%(single_note)s</p>
      </article>

      <article class="plan-card featured" id="planInstitution">
        <span class="plan-ribbon">For classrooms</span>
        <h2 class="plan-name">%(inst_name)s</h2>
        <p class="plan-desc">%(inst_tagline)s</p>
        <div class="plan-price"><strong>%(inst_price)s</strong><span>%(inst_period)s</span></div>
        <ul class="plan-features">
%(inst_features)s
        </ul>
        <div class="plan-actions">
          <a class="btn primary" id="payInstitutionLink" href="#" target="_blank" rel="noopener" hidden>Continue to payment</a>
          <button type="button" class="btn primary" id="requestInstitutionBtn" data-plan="institution">Request Institution plan</button>
          <button type="button" class="btn ghost" id="institutionCompareBtn">Compare features</button>
        </div>
        <p class="plan-note" id="institutionNote">%(inst_note)s</p>
      </article>

      <article class="plan-card" id="planEnterprise">
        <h2 class="plan-name">%(ent_name)s</h2>
        <p class="plan-desc">%(ent_tagline)s</p>
        <div class="plan-price"><strong>%(ent_price)s</strong><span>%(ent_period)s</span></div>
        <ul class="plan-features">
%(ent_features)s
        </ul>
        <div class="plan-actions">
          <a class="btn primary" id="payEnterpriseLink" href="#" target="_blank" rel="noopener" hidden>Continue to payment</a>
          <button type="button" class="btn primary" id="requestEnterpriseBtn" data-plan="enterprise">Request Enterprise plan</button>
          <a class="btn ghost" id="contactSalesLink" href="#" hidden>Email sales</a>
        </div>
        <p class="plan-note" id="enterpriseNote">%(ent_note)s</p>
      </article>
    </section>

    <section class="card" id="requestSection" style="margin-top:22px" aria-labelledby="requestTitle">
      <div class="console-card-head">
        <div>
          <h2 id="requestTitle">Request a plan</h2>
          <p id="requestIntro">Requests are reviewed by an administrator. Nothing is charged automatically on this site. Questions first? <a class="link" href="/contact">Contact us</a>.</p>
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
              <option value="institution">Institution — $4 per student / month (quoted)</option>
              <option value="enterprise">Enterprise — custom annual agreement</option>
            </select>
            <span class="hint" id="reqPlanHint">Institution requests create a new institution with a default 100 seats once approved.</span>
          </div>
          <div class="field">
            <label for="reqOrg">Organization name</label>
            <input id="reqOrg" name="organizationName" type="text" maxlength="80" placeholder="e.g. Northside Coding Academy" autocomplete="organization">
            <span class="hint" id="reqOrgHint">Shown to the administrator reviewing your request.</span>
          </div>
          <div class="field span-all">
            <label for="reqNote">Note (optional)</label>
            <textarea id="reqNote" name="note" maxlength="500" placeholder="Expected number of students, classes, or SSO requirements."></textarea>
          </div>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn primary" id="reqSubmitBtn">Submit plan request</button>
          <span class="status" id="reqMsg" role="status" aria-live="polite"></span>
        </div>
      </form>
    </section>

    <section class="compare-wrap" id="compare" aria-labelledby="compareTitle">
      <div class="section-head" style="margin-bottom:10px">
        <h2 id="compareTitle" style="margin:0;font-size:20px">Compare plans</h2>
      </div>
      <div class="table-wrap table-scroll">
        <table class="compare-table">
          <thead>
            <tr><th scope="col">Feature</th><th scope="col">Single User</th><th scope="col">Institution</th><th scope="col">Enterprise</th></tr>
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
        <p>There is no online checkout on this site. Plan requests are saved as pending records, and an administrator approves or rejects them in the admin console. Approving an Institution or Enterprise request activates the plan or creates the institution.</p>
        <ul>
          <li>No hidden charges or automatic renewals on this site.</li>
          <li>No card details are collected or stored by Code Squared.</li>
          <li>Institution and Enterprise features stay off until an administrator approves the plan.</li>
        </ul>
      </div>
      <div class="card">
        <h3>For teachers and admins</h3>
        <p>Once an institution is active, its organization admin can invite teachers and students with single-use invitation links and review institution audit events. Teachers get class join codes, rosters, and assignments built from the 200 practice problems.</p>
        <p>Enterprise adds Cloudflare Access or OIDC sign-in for configured providers, optional SSO-only enforcement, and domain auto-join. Providers that are not configured are shown as unavailable on the sign-in page.</p>
        <div class="quick-links">
          <a class="btn small" href="/login">Sign in</a>
          <a class="btn small" href="/contact">Contact us</a>
          <a class="btn small" href="https://playgroundofcodesquared.pages.dev/" rel="noopener">Try the compiler</a>
        </div>
      </div>
    </section>

    <section class="pricing-faq" aria-labelledby="pricingFaqTitle">
      <h2 id="pricingFaqTitle" style="font-size:20px;margin:0 0 10px">Pricing FAQ</h2>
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
        'single_name': esc(single['name']), 'single_tagline': esc(single['tagline']),
        'single_price': esc(single['price']), 'single_period': esc(single['period']),
        'single_features': card_features('single_user'), 'single_note': esc(single['note']),
        'inst_name': esc(inst['name']), 'inst_tagline': esc(inst['tagline']),
        'inst_price': esc(inst['price']), 'inst_period': esc(inst['period']),
        'inst_features': card_features('institution'), 'inst_note': esc(inst['note']),
        'ent_name': esc(ent['name']), 'ent_tagline': esc(ent['tagline']),
        'ent_price': esc(ent['price']), 'ent_period': esc(ent['period']),
        'ent_features': card_features('enterprise'), 'ent_note': esc(ent['note']),
        'compare_rows': compare_rows(), 'faq': faq_items(), 'footer': FOOTER
    }


def main():
    content = build()
    path = os.path.join(ROOT, 'pricing.html')
    if CHECK:
        with open(path, encoding='utf-8') as f:
            existing = f.read()
        if existing != content:
            raise SystemExit('STALE pricing.html — run tools/build_pricing.py')
        print('build_pricing: pricing.html matches data/plans.json')
        return
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(content)
    print('build_pricing: wrote pricing.html')


if __name__ == '__main__':
    main()
