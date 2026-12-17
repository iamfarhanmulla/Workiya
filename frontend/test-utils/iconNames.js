import fs from "node:fs";
import path from "node:path";

// Finds every icon name written in the app's source, so a test can check each one is in
// components/iconMap.js. Icon names show up in many shapes, so several scans run:
// literal Material spans and icon props, quoted strings inside icon expressions
// (ternaries, `x || "y"`), *_ICONS maps, [icon, "Label", ...] / ["#id", "Label", icon] tuples,
// and any snake_case string (a Material habit) that is not a known non-icon value.

const NAME = "([a-z][a-z0-9_]*)";
// A quoted name that is a result (start, or after ?, :, || or ??), not a compared value.
const RESULT = new RegExp(`(?:^\\s*|[?:|]\\s*)["']${NAME}["']`, "g");

// snake_case strings in the source that are data, not icons.
const NOT_ICONS = new Set(["wk_user"]);

const DIRECT = [
  new RegExp(`material-symbols-outlined[^>]*>\\s*${NAME}\\s*<`, "g"),
  new RegExp(`\\bicon(?!Tone)\\w*=["']${NAME}["']`, "g"),
  new RegExp(`\\bicon(?!Tone)\\w*:\\s*["']${NAME}["']`, "g"),
  new RegExp(`Icon\\b[^>]*\\bname=["']${NAME}["']`, "g"),
  // Tuples of three or more: [icon, "Label", ...] and [..., "Label", icon].
  new RegExp(`\\[\\s*["']${NAME}["'],\\s*["'\`][A-Z$][^"'\`]*["'\`],`, "g"),
  new RegExp(`,\\s*["'\`][A-Z$][^"'\`]*["'\`],\\s*["']${NAME}["']\\s*\\]`, "g"),
];

const EXPRESSIONS = [
  /(?:\bicon(?!Tone)\w*|Icon\b[^>]*\bname)=\{([^}]*)\}/g,
  /material-symbols-outlined[^>]*>\s*\{([^}]*)\}/g,
  /\b[A-Z_]*ICONS?\s*=\s*(?:Object\.freeze\()?\{([\s\S]*?)\}/g,
];

const SNAKE = /["']([a-z][a-z0-9]*(?:_[a-z0-9]+)+)["']/g;

// Comments hold examples, not icons: drop whole-line and block comments first.
const COMMENTS = /^\s*\/\/.*$|\/\*[\s\S]*?\*\//gm;

export function namesIn(source) {
  const src = source.replace(COMMENTS, "");
  const direct = DIRECT.flatMap((re) => [...src.matchAll(re)].map((m) => m[1]));
  const inExpr = EXPRESSIONS.flatMap((re) => [...src.matchAll(re)]
    .flatMap((m) => [...m[1].matchAll(RESULT)].map((q) => q[1])));
  const snake = [...src.matchAll(SNAKE)].map((m) => m[1]).filter((n) => !NOT_ICONS.has(n));
  return [...direct, ...inExpr, ...snake];
}

function sourceFiles(root) {
  return ["app", "components", "lib", "hooks"].flatMap((d) => {
    const dir = path.join(root, d);
    return fs.readdirSync(dir, { recursive: true })
      .filter((f) => /\.jsx?$/.test(f) && !/\.test\./.test(f) && !f.includes("marketing"))
      .map((f) => path.join(dir, f));
  });
}

// All icon names used under root (the frontend folder), as a Set.
export default function collectIconNames(root) {
  return new Set(sourceFiles(root).flatMap((file) => namesIn(fs.readFileSync(file, "utf8"))));
}
