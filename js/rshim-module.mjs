// Shim for Node.js 'module' built-in used by webr.mjs (createRequire).
// webR uses createRequire to locate internal modules; most are bundled in
// the main file, so a minimal throwing require is sufficient for the paths
// it actually tries to resolve at runtime.
export function createRequire(/* url */) {
  return function (id) {
    throw new Error("Cannot require module '" + id + "' (no Node module resolver in browser build).");
  };
}
export function createRequireFromPath(/* url */) {
  return createRequire();
}
