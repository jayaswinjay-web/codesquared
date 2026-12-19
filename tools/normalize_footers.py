#!/usr/bin/env python3
"""Normalize the shared footer across root HTML pages (idempotent)."""
import glob, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FOOTER = ('<footer class="footer"><div class="footer-inner"><span>CODE SQUARED</span>'
          '<span class="small"><a class="link" href="/practice">Practice</a> · '
          '<a class="link" href="/learn">Learn</a> · <a class="link" href="/compete">Compete</a> · '
          '<a class="link" href="/pricing">Pricing</a> · <a class="link" href="/about">About</a> · '
          '<a class="link" href="/privacy">Privacy</a> · <a class="link" href="/terms">Terms</a> · '
          '<a class="link" href="/contact">Contact</a></span></div></footer>')

changed = []
for path in sorted(glob.glob(os.path.join(ROOT, '*.html'))):
    name = os.path.basename(path)
    if name == 'index.html':
        continue  # landing page has its own landing-footer, handled separately
    with open(path, encoding='utf-8') as f:
        text = f.read()
    new, n = re.subn(r'<footer class="footer">.*?</footer>', FOOTER, text, flags=re.S)
    if n and new != text:
        with open(path, 'w', encoding='utf-8', newline='\n') as f:
            f.write(new)
        changed.append(name)

print('normalized footers:', changed if changed else 'none (already standard)')
