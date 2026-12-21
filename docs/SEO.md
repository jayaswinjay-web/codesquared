# SEO and canonical decisions

## Main site (`codesquared.pages.dev`)

- Public, guest-accessible pages carry self-referencing canonicals and are
  listed in `sitemap.xml`: `/`, `/contests`, `/compete`, `/leaderboard`,
  `/interview`, `/challenges`, `/games`, `/community`, `/pricing`, `/about`,
  `/privacy`, `/terms`, `/contact`.
- Account-gated routes (`/learn*`, `/practice*`, `/problem*`, `/profile`,
  `/account`, `/admin`, `/institution`, `/batches`, `/awards`, `/certificate`,
  `/dashboard`, `/student`, `/subscription`) are `noindex`, disallowed in
  `robots.txt`, and excluded from `sitemap.xml` because guests are redirected
  to sign-in. The legacy `/playground` route is a 301 redirect to the
  standalone playground origin, so it is not listed in the main-site sitemap.
- `/learn/jts` review: the JTS GO track overview is kept. It is linked from
  the home track grid and Learn page, is protected by the server-side session
  middleware, returns 200 for signed-in learners, and lists all 20 JTS GO
  lessons. Its metadata distinguishes JTS GO (CODE SQUARED's built-in teaching
  language) from the separate Go language.

## Playground site (`playgroundofcodesquared.pages.dev`)

- Canonical decision: the generic editor at `/editor` keeps a single canonical
  for the language picker. Each supported language also has a crawlable editor
  document at `/editor/<key>/` with its own self-referencing canonical and
  Open Graph URL. The shared app reads the language from that path, so these
  are real per-language pages rather than query-string duplicates.
- In-app links such as `/editor?lang=python&only=1` still work for the
  single-language editor flow; they are not listed separately in the sitemap.
- The landing page declares `https://playgroundofcodesquared.pages.dev/` as its
  canonical. `sitemap.xml` lists `/`, `/editor`, and `/editor/<key>/` for all
  19 languages so crawlers can discover each language entry point.
- Both sites have Open Graph and Twitter metadata (`og:image`,
  `twitter:card=summary_large_image`) pointing at absolute `/og-image.png`
  assets (1200x630).
- Sitemaps include a `<lastmod>` date (`SITEMAP_LASTMOD` in
  `tools/build_static.py`, deterministic for `--check`; update it when public
  content changes).
- The playground has its own `robots.txt` pointing at its sitemap and does not
  disallow any sitemap URL.
