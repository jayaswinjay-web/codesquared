/* Legacy /playground route.
 * Top-level visits are redirected to the standalone compiler site.
 * Embedded compiler iframes keep working on the main origin (same-origin
 * handoff + postMessage bridge) via ?embed=1 or Sec-Fetch-Dest: iframe.
 */
export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const dest = String(context.request.headers.get('Sec-Fetch-Dest') || '').toLowerCase();
  const embed = url.searchParams.get('embed') === '1' || dest === 'iframe';
  if (embed) return context.next();

  const target = new URL('https://playgroundofcodesquared.pages.dev/editor');
  const lang = url.searchParams.get('lang');
  const only = url.searchParams.get('only');
  if (lang) target.searchParams.set('lang', lang);
  if (only) target.searchParams.set('only', only);
  return Response.redirect(target.toString(), 301);
}
