// Guards against the mistakes that have actually broken the game before:
//  - a function declared twice in one scope (the second silently wins),
//  - a local name hiding an import or a top-level function of the same file,
//  - a name that refers to nothing (a typo, or something left behind when code moved),
//  - startup code reaching a let/const before its line has run (the game hangs on load).
import { describe, expect, test } from "bun:test";
import { readdirSync } from "fs";
import { analyse, type Binding, type Ref, type Scope } from "./scope.ts";

const DIR = require("path").join(import.meta.dir, "../public/js/");
const FILES = readdirSync(DIR).filter((f) => f.endsWith(".js")).sort();
const parsed = new Map(FILES.map((f) => [f, analyse(require("fs").readFileSync(DIR + f, "utf8"))]));

const BROWSER = new Set(("window document navigator localStorage sessionStorage indexedDB requestAnimationFrame cancelAnimationFrame performance location history " +
  "HTMLElement HTMLCanvasElement Image AudioContext OfflineAudioContext webkitAudioContext getComputedStyle matchMedia innerWidth innerHeight devicePixelRatio " +
  "CompressionStream DecompressionStream Blob URL Response ResizeObserver IntersectionObserver MutationObserver KeyboardEvent MouseEvent PointerEvent Event CustomEvent " +
  "screen alert confirm prompt FileReader visualViewport DOMParser Notification Option ClipboardItem SpeechSynthesisUtterance speechSynthesis").split(" "));
const known = (name: string) => name in globalThis || BROWSER.has(name);

const where = (f: string, b: { line: number }) => `${f}:${b.line}`;

type Analysis = ReturnType<typeof analyse>;
function dupes(f: string, a: Analysis, bad: string[]) {
  for (const d of a.dupes) if (!(d.first.kind === "var" && d.second.kind === "var")) bad.push(`${d.name} at ${where(f, d.first)} and ${where(f, d.second)}`);
}
function shadows(f: string, a: Analysis, bad: string[]) {
    {
      const guarded = new Map<string, Binding>();
      for (const b of a.top.names.values()) if (b.kind === "import" || b.kind === "function") guarded.set(b.name, b);
      for (const b of a.bindings) {
        if (b.scope === a.top) continue;
        const g = guarded.get(b.name);
        if (g) bad.push(`${b.name} at ${where(f, b)} hides the ${g.kind} at ${where(f, g)}`);
      }
    }
}
function unknown(f: string, a: Analysis, bad: string[]) {
  for (const r of a.refs) if (!r.binding && !known(r.name)) bad.push(`${r.name} at ${f}:${r.node.loc.start.line}`);
}
function loadOrder(f: string, a: Analysis, bad: string[]) {
    {
      // which function scope each ref runs in immediately (not inside a nested function)
      const fnOf = (s: Scope) => { let c: Scope | null = s; while (c && !c.isFunction) c = c.parent; return c!; };
      const refsIn = new Map<Scope, Ref[]>();
      for (const r of a.refs) { const s = fnOf(r.scope); if (!refsIn.has(s)) refsIn.set(s, []); refsIn.get(s)!.push(r); }
      const declOf = new Map<Binding, Scope>(); // function declaration binding -> its body scope
      for (const s of a.scopes) if (s.isFunction && s.node.type === "FunctionDeclaration" && s.parent) {
        const b = s.parent.names.get(s.node.id.name);
        if (b && b.node === s.node.id) declOf.set(b, s);
      }
      const called = (r: Ref) => r.node._parentCall === true;
      // mark identifiers that are the callee of a call
      const markCalls = (n: any) => {
        if (!n || typeof n.type !== "string") return;
        if (n.type === "CallExpression" && n.callee.type === "Identifier") n.callee._parentCall = true;
        for (const k in n) { if (k === "loc") continue; const v = n[k]; if (Array.isArray(v)) v.forEach(markCalls); else if (v && typeof v.type === "string") markCalls(v); }
      };
      markCalls(a.ast);
      // for each function scope X whose body runs in order (the module itself, and every function body),
      // walk what its statements touch right away, following calls into functions declared in X
      for (const X of a.scopes) {
        if (!X.isFunction) continue;
        const lexical = (b: Binding | null) => b && b.scope === X && (b.kind === "let" || b.kind === "const" || b.kind === "class");
        const own = refsIn.get(X) ?? [];
        for (const r of own) {
          if (lexical(r.binding) && r.node.start < r.binding!.start && r.node._typeofArg !== true) bad.push(`${r.name} used at ${f}:${r.node.loc.start.line} before its declaration at line ${r.binding!.line}`);
          if (!called(r) || !r.binding || !declOf.has(r.binding) || r.binding.scope !== X) continue;
          // follow the call (and the calls it makes) into functions declared in X
          const seen = new Set<Scope>(), stack = [declOf.get(r.binding)!], path = new Map<Scope, string>([[declOf.get(r.binding)!, r.name]]);
          while (stack.length) {
            const G = stack.pop()!;
            if (seen.has(G)) continue;
            seen.add(G);
            for (const q of refsIn.get(G) ?? []) {
              if (lexical(q.binding) && q.binding!.start > r.node.start) bad.push(`${q.name} (line ${q.binding!.line}) reached at load from ${f}:${r.node.loc.start.line} via ${path.get(G)}()`);
              if (called(q) && q.binding && q.binding.scope === X && declOf.has(q.binding) && !seen.has(declOf.get(q.binding)!)) {
                const H = declOf.get(q.binding)!;
                path.set(H, `${path.get(G)}() → ${q.name}`);
                stack.push(H);
              }
            }
          }
        }
      }
    }
}

/**
 * The renderer and main.js build their pieces with createX({ get name() { ... }, ... }). Every
 * ctx.name a piece reads must be passed in at its call, or it's undefined at run time.
 */
function ctxNames(files: Map<string, Analysis>) {
  const walk = (n: any, fn: (n: any) => void) => {
    if (!n || typeof n.type !== "string") return;
    fn(n);
    for (const k in n) { if (k === "loc") continue; const v = n[k]; if (Array.isArray(v)) v.forEach((c) => walk(c, fn)); else if (v && typeof v.type === "string") walk(v, fn); }
  };
  const needs = new Map<string, { file: string; names: Map<string, number> }>(); // factory -> ctx.name -> line
  const given = new Map<string, Set<string>>(); // factory -> names passed
  for (const [f, a] of files) {
    for (const st of a.ast.body) {
      const d = st.type === "ExportNamedDeclaration" ? st.declaration : st;
      if (d?.type !== "FunctionDeclaration" || !/^create[A-Z]/.test(d.id.name) || d.params[0]?.name !== "ctx") continue;
      const names = new Map<string, number>();
      walk(d.body, (n) => { if (n.type === "MemberExpression" && !n.computed && n.object.type === "Identifier" && n.object.name === "ctx") names.set(n.property.name, n.loc.start.line); });
      needs.set(d.id.name, { file: f, names });
    }
    walk(a.ast, (n) => {
      if (n.type !== "CallExpression" || n.callee.type !== "Identifier" || !/^create[A-Z]/.test(n.callee.name) || n.arguments[0]?.type !== "ObjectExpression") return;
      const set = given.get(n.callee.name) ?? new Set<string>();
      for (const p of n.arguments[0].properties) if (p.type === "Property" && !p.computed) set.add(p.key.name ?? p.key.value);
      given.set(n.callee.name, set);
    });
  }
  const bad: string[] = [];
  for (const [fn, { file, names }] of needs) {
    const set = given.get(fn);
    if (!set) continue; // not built with a ctx object literal anywhere we can see
    for (const [name, line] of names) if (!set.has(name)) bad.push(`ctx.${name} at ${file}:${line} is not passed to ${fn}()`);
  }
  return bad;
}

const CHECKS = { dupes, shadows, unknown, loadOrder, ctxNames };
const run = (check: (f: string, a: Analysis, bad: string[]) => void, files = parsed) => {
  const bad: string[] = [];
  for (const [f, a] of files) check(f, a, bad);
  return [...new Set(bad)];
};
const snippet = (src: string) => new Map([["snippet.js", analyse(src)]]);

describe("lint", () => {
  test("no name is declared twice in the same scope", () => expect(run(dupes)).toEqual([]));
  test("no local name hides an import or a top-level function of its file", () => expect(run(shadows)).toEqual([]));
  test("every name refers to something", () => expect(run(unknown)).toEqual([]));
  test("code that runs at load never reaches a let or const before its line", () => expect(run(loadOrder)).toEqual([]));
  test("every ctx.name a module reads is passed in where it's built", () => expect(ctxNames(parsed)).toEqual([]));

  test("the checks catch the mistakes they are for", () => {
    const lines = (...l: string[]) => snippet(l.join("\n"));
    // the updateSignals mix-up: inside a function body the second one silently wins
    expect(run(dupes, lines("function render() {", "  function a() {}", "  function b() {}", "  function a() {}", "}"))).toHaveLength(1);
    expect(run(shadows, lines('import { tr } from "./i18n.js";', "function f() { const tr = 1; return tr; }"))).toHaveLength(1);
    expect(run(unknown, lines("function f() { return junctionTyles(); }"))).toHaveLength(1);
    // the hang on load: startup calls a function that reaches a const made further down
    expect(run(loadOrder, lines("function setTool() { homeOf(); }", "function startGame() { setTool(); }", "startGame();", "const homeOf = () => 1;"))).toHaveLength(1);
    expect(run(loadOrder, lines("const x = later + 1;", "let later = 2;"))).toHaveLength(1);
    // fine: the late const is only reached from a handler, after load
    expect(run(loadOrder, lines("function f() { return late; }", "addEventListener('click', () => f());", "const late = 1;"))).toEqual([]);
    expect(ctxNames(lines("export function createRain(ctx) { return ctx.camera.position; }", "createRain({ get scene() { return 1; } });"))).toHaveLength(1);
    expect(Object.keys(CHECKS)).toHaveLength(5);
  });
});
