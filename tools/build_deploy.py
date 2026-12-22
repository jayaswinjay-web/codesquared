#!/usr/bin/env python3
"""Build clean deployment staging directories for Cloudflare Pages.

`wrangler pages deploy` only ignores a small hard-coded set of paths and does
not read `.assetsignore`. Deploying the repository root therefore uploads
tests, docs, migrations, local logs and other repository-only files as public
static assets. This script assembles minimal, allow-listed directories that
contain only public runtime assets:

    python -X utf8 tools/build_deploy.py
    # -> dist/deploy-main/        (static assets for `codesquared`)
    # -> dist/deploy-playground/  (static assets for `playgroundofcodesquared`)

Pages Functions are NOT copied into staging. `wrangler pages deploy` bundles
`<cwd>/functions`:
  * Main site: deploy `dist/deploy-main` while cwd is the repository root so
    the root `functions/` directory is bundled.
  * Standalone compiler: deploy with cwd set to `dist/deploy-playground` (no
    `functions/` exists there) so main-site APIs are not duplicated on the
    standalone origin. See docs/DEPLOYMENT.md for exact commands.
"""

from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Root-level public assets that are not *.html and must be deployed as-is.
MAIN_ROOT_ASSETS = (
    "_headers",
    "app.js",
    "clang-worker.js",
    "coi-sw.js",
    "favicon.svg",
    "java-gui.js",
    "java-replay-worker-src.js",
    "jts-lang.js",
    "landing.css",
    "manifest.webmanifest",
    "og-image.png",
    "python-preludes.js",
    "python-worker.js",
    "robots.txt",
    "sitemap.xml",
    "styles.css",
    "toolchain-sw.js",
)

# Public runtime directories for the main site. Includes vendor/ (third-party
# runtimes, including ignored dist/ builds present in the working tree).
MAIN_PUBLIC_DIRS = ("css", "data", "js", "learn", "practice", "vendor")

MAIN_REQUIRED = (
    "_headers",
    "index.html",
    "contact.html",
    "pricing.html",
    "learn.html",
    "practice.html",
    "problem.html",
    "playground.html",
    "admin.html",
    "student-verification.html",
    "assessments.html",
    "app.js",
    "toolchain-sw.js",
    "robots.txt",
    "sitemap.xml",
    "manifest.webmanifest",
    "og-image.png",
    "favicon.svg",
    "css/site.css",
    "js/site.js",
    "js/admin.js",
    "js/student-verification.js",
    "data/plans.json",
    "data/languages.json",
    "data/lessons.json",
    "data/tracks.json",
    "data/problems.json",
    "learn/algorithms.html",
    "learn/algorithms/lesson-1.html",
    "practice/p001.html",
    "vendor/wasm-oj/dist/index.js",
    "vendor/kotlin/kotlin-compiler-worker.js",
)

PLAYGROUND_LANG_KEYS = (
    "python", "c", "cpp", "java", "csharp", "node", "react", "jts", "go",
    "rust", "typescript", "php", "kotlin", "r", "scala", "sql", "oracle",
    "angular", "pypy"
)

PLAYGROUND_REQUIRED = (
    "_headers",
    "index.html",
    "editor.html",
    "404.html",
    "app.js",
    "compiler-child.js",
    "compiler-protocol.js",
    "robots.txt",
    "sitemap.xml",
    "manifest.webmanifest",
    "og-image.png",
    "favicon.svg",
    "styles.css",
    "js/angular-runner.js",
    "vendor/wasm-oj/dist/index.js",
    "vendor/kotlin/kotlin-compiler-worker.js",
    "vendor/scala/worker.js",
) + tuple(f"editor/{key}/index.html" for key in PLAYGROUND_LANG_KEYS)

# Names that must never appear at the top of either staging directory.
FORBIDDEN_TOP_LEVEL = {
    ".assetsignore",
    ".git",
    ".gitignore",
    ".wrangler",
    "CHANGELOG.md",
    "CONTRIBUTORS.md",
    "README.md",
    "docs",
    "firebase-debug.log",
    "functions",
    "migrations",
    "node_modules",
    "package-lock.json",
    "package.json",
    "playground-site",
    "playwright.config.js",
    "probe-worker.js",
    "serve.py",
    "test-results",
    "tests",
    "tools",
    "wrangler.toml",
}

# Repository-only directories never copied from public asset trees.
SKIP_DIR_NAMES = {
    ".git",
    ".wrangler",
    "__pycache__",
    "docs",
    "functions",
    "migrations",
    "node_modules",
    "playground-site",
    "test-results",
    "tests",
    "tools",
}

SKIP_FILE_NAMES = {".DS_Store", "Thumbs.db"}


def fail(message: str) -> None:
    print(f"build_deploy: error: {message}", file=sys.stderr)
    raise SystemExit(1)


def prepare_output(path: Path) -> None:
    resolved = path.resolve()
    if resolved == ROOT or resolved == ROOT.parent or resolved.parent == resolved:
        fail(f"refusing to use unsafe output directory: {resolved}")
    for protected in ("functions", "playground-site", "docs", "tests", "tools", "migrations", "data"):
        protected_path = (ROOT / protected).resolve()
        if resolved == protected_path or protected_path in resolved.parents:
            fail(f"refusing to write inside source directory: {resolved}")
    if path.exists():
        if path.is_dir():
            shutil.rmtree(path)
        else:
            path.unlink()
    path.mkdir(parents=True, exist_ok=True)


def copy_file(src: Path, dst: Path) -> None:
    if src.is_symlink() or not src.is_file():
        fail(f"not a regular file: {src}")
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)


def copy_public_tree(src_root: Path, dst_root: Path) -> None:
    for src in sorted(src_root.rglob("*")):
        rel = src.relative_to(src_root)
        parts = rel.parts
        if any(part.startswith(".") or part in SKIP_DIR_NAMES for part in parts):
            continue
        if src.name in SKIP_FILE_NAMES or src.is_dir():
            continue
        if src.is_symlink():
            continue
        if not src.is_file():
            continue
        # Vendored third-party license/readme files under vendor/ are kept;
        # repository docs/config outside vendor/ are not.
        if src_root.name != "vendor" and src.suffix.lower() in {".md", ".py", ".log", ".toml"}:
            continue
        copy_file(src, dst_root / rel)


def relative_files(root: Path) -> list[str]:
    return sorted(
        str(p.relative_to(root)).replace("\\", "/")
        for p in root.rglob("*")
        if p.is_file()
    )


def validate_staging(target: str, out: Path, required: tuple[str, ...]) -> list[str]:
    files = relative_files(out)
    top = {p.name for p in out.iterdir()}
    leaked = sorted(top & FORBIDDEN_TOP_LEVEL)
    if leaked:
        fail(f"{target}: forbidden top-level entries in staging: {', '.join(leaked)}")

    for rel in files:
        parts = rel.split("/")
        if any(part in SKIP_DIR_NAMES for part in parts):
            fail(f"{target}: forbidden path in staging: {rel}")
        if rel.endswith("/firebase-debug.log") or rel == "firebase-debug.log":
            fail(f"{target}: local log leaked into staging: {rel}")
        if rel.startswith("vendor/"):
            continue
        if rel.lower().endswith((".md", ".py", ".log", ".toml")):
            fail(f"{target}: repository-only file leaked into staging: {rel}")

    missing = [rel for rel in required if rel not in files]
    if missing:
        fail(f"{target}: staging is missing required files: {', '.join(missing)}")

    for rel in files:
        p = out / rel
        if p.is_symlink():
            fail(f"{target}: staging contains a symlink: {rel}")
    return files


def report(target: str, out: Path, files: list[str]) -> None:
    size = sum((out / rel).stat().st_size for rel in files)
    try:
        shown = out.relative_to(ROOT)
    except ValueError:
        shown = out
    print(f"build_deploy: {target} -> {shown} ({len(files)} files, {size / 1024 / 1024:.2f} MB)")


def build_main(out: Path) -> None:
    prepare_output(out)
    html_files = sorted(ROOT.glob("*.html"))
    if not html_files:
        fail("no root HTML pages found")
    for src in html_files:
        copy_file(src, out / src.name)
    for name in MAIN_ROOT_ASSETS:
        src = ROOT / name
        if not src.is_file():
            fail(f"missing required main-site asset: {name}")
        copy_file(src, out / name)
    for dirname in MAIN_PUBLIC_DIRS:
        src_dir = ROOT / dirname
        if not src_dir.is_dir():
            fail(f"missing required public directory: {dirname}/")
        copy_public_tree(src_dir, out / dirname)
    files = validate_staging("main", out, MAIN_REQUIRED)
    report("main", out, files)


def build_playground(out: Path) -> None:
    src_root = ROOT / "playground-site"
    if not src_root.is_dir():
        fail("missing playground-site/ directory")
    app_main = (ROOT / "app.js").read_bytes()
    app_playground = (src_root / "app.js").read_bytes()
    if app_main != app_playground:
        fail("app.js differs between the main site and playground-site/app.js")

    prepare_output(out)
    for src in sorted(src_root.rglob("*")):
        rel = src.relative_to(src_root)
        parts = rel.parts
        if any(part.startswith(".") or part in SKIP_DIR_NAMES for part in parts):
            continue
        if src.name in SKIP_FILE_NAMES or src.is_dir():
            continue
        if src.is_symlink() or not src.is_file():
            continue
        # Top-level repository metadata (if accidentally added) is excluded;
        # vendored third-party licenses/READMEs under vendor/ are kept.
        if len(parts) == 1 and (src.suffix.lower() in {".md", ".py", ".log", ".toml", ".lock"}):
            continue
        copy_file(src, out / rel)

    files = validate_staging("playground", out, PLAYGROUND_REQUIRED)
    report("playground", out, files)


def main() -> int:
    parser = argparse.ArgumentParser(description="Build clean Cloudflare Pages deployment staging directories.")
    parser.add_argument("--target", choices=("main", "playground", "all"), default="all")
    parser.add_argument("--out", help="output directory (only with --target main or --target playground)")
    args = parser.parse_args()

    if args.out and args.target == "all":
        fail("--out can only be used with a single --target")

    if args.target in ("main", "all"):
        out = Path(args.out).resolve() if args.out else ROOT / "dist" / "deploy-main"
        build_main(out)
    if args.target in ("playground", "all"):
        out = Path(args.out).resolve() if args.out else ROOT / "dist" / "deploy-playground"
        build_playground(out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
