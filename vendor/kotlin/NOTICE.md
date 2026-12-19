# Licensing and third-party notices

## What the MIT license covers

The [MIT license](LICENSE) in this repository applies only to the files written
for this playground:

- `index.html`
- `how-it-works.html`

## What it does not cover

The other files are build outputs made from other people's work. They are not
relicensed here and stay under their own terms.

| Files | Built from | License |
|---|---|---|
| `kotlin-compiler-worker.js`, `kotlin-compiler-worker.js.wasm`, `kotlin-analysis-worker.js`, `kotlin-analysis-worker.js.wasm` | The Kotlin compiler and the Kotlin Analysis API ([JetBrains/kotlin](https://github.com/JetBrains/kotlin)) | Apache License 2.0 |
| same files | The compiler and analysis hosts, bytecode patches and worker protocol from [alex28sh/wasm-code-editor](https://github.com/alex28sh/wasm-code-editor) | No license published yet (see below) |
| same files | Translated to WebAssembly with Oracle GraalVM Web Image, optimized with [Binaryen](https://github.com/WebAssembly/binaryen) | Oracle GraalVM: GraalVM Free Terms and Conditions. Binaryen: Apache License 2.0 |
| `kotlin-stdlib-wasm-js.bin` | The Kotlin standard library for Kotlin/Wasm | Apache License 2.0 |

The pages also load [CodeMirror 5](https://github.com/codemirror/codemirror5)
(MIT) from a CDN. It is not stored in this repository.

## About alex28sh/wasm-code-editor

At the time of writing (November 2026) that project has no license file, so
its author keeps all rights to it. The parts of the worker modules that come
from it are included here with credit, but this repository cannot grant anyone
rights to them. If you want to reuse the worker modules, ask the author, or
follow the [license request](https://github.com/alex28sh/wasm-code-editor/issues/1)
on that project. If the author objects to these builds being hosted here, they
will be removed.
