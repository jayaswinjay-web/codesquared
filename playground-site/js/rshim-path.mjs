// Shim for Node.js 'path' built-in used by webr.mjs.
export const sep = '/';
export const delimiter = ':';
export function posixJoin(...parts) {
  return parts.filter(Boolean).join('/').replace(/\/+/g, '/');
}
export function join(...parts) { return posixJoin(...parts); }
export function resolve(...parts) {
  return posixJoin(...parts.filter(p => p && p.length > 0)) || '/';
}
export function dirname(p) {
  var s = String(p);
  var i = s.lastIndexOf('/');
  return i <= 0 ? '/' : s.slice(0, i);
}
export function basename(p) {
  var s = String(p);
  var i = s.lastIndexOf('/');
  return i < 0 ? s : s.slice(i + 1);
}
export function extname(p) {
  var s = String(p);
  var i = s.lastIndexOf('.');
  var slash = s.lastIndexOf('/');
  if (i < 0 || (slash >= 0 && i < slash)) return '';
  return s.slice(i);
}
export function normalize(p) { return resolve(p); }
export function isAbsolute(p) { return String(p).startsWith('/'); }
export const posix = {
  sep: sep, delimiter: delimiter, join: join, resolve: resolve,
  dirname: dirname, basename: basename, extname: extname,
  normalize: normalize, isAbsolute: isAbsolute
};
export const win32 = posix;
export default posix;
