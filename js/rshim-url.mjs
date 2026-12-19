// Shim for Node.js 'url' built-in used by webr.mjs.
export function fileURLToPath(url) {
  try { return new URL(url).pathname; } catch (e) { return String(url); }
}
export function pathToFileURL(path) {
  try { return new URL(String(path), 'file://'); } catch (e) { return { href: String(path) }; }
}
export function format(urlObj) {
  if (!urlObj) return '';
  return typeof urlObj === 'string' ? urlObj : urlObj.href || String(urlObj);
}
export function parse(urlStr) {
  try { return new URL(urlStr); } catch (e) { return { href: String(urlStr), pathname: String(urlStr) }; }
}
export function resolve(from, to) {
  try { return new URL(to, from).href; } catch (e) { return String(to); }
}
export default {
  fileURLToPath: fileURLToPath,
  pathToFileURL: pathToFileURL,
  format: format,
  parse: parse,
  resolve: resolve
};
