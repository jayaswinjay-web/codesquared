# Scala 3 compiler in the browser (vendor/scala)

`worker.js` and `memory-fs.js` come from the Scala 3 browser IDE in
[univalence-xyz/scala3-on-wasm](https://github.com/univalence-xyz/scala3-on-wasm)
(branch `browser`, commit 357051c857d4ffd5d1e1bfc9a56f0cbf5943a325),
`compiler/browser-ide/`. Scala 3 itself is
[scala/scala3](https://github.com/scala/scala3), licensed under Apache 2.0.

The heavy compiler assets (compiler Wasm image, compile-time classpath jars,
Scala.js runtime IR) are NOT stored in this repository: they are served
same-origin by `toolchain-sw.js` from the upstream GitHub raw URLs under
`/vendor/scala/assets/` and cached by the browser after the first download
(about 62 MB total).

Requirements: a browser with WebAssembly JSPI, Wasm GC and exception
handling (Chrome/Edge 137+).

The program is compiled with the real Scala 3 compiler, linked with the
Scala.js linker, and executed in the page. `StdIn.readLine` is supported
interactively through the terminal.
