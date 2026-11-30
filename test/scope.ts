// A small scope resolver over acorn's AST. It links every identifier that is read or
// written to the declaration it refers to, and records every declaration with its scope.
// Used by the lint test (shadowed imports, duplicate functions) and by refactoring scripts.
import * as acorn from "acorn";

export type Scope = { parent: Scope | null; names: Map<string, Binding>; node: any; isFunction: boolean; depth: number };
export type Binding = { name: string; kind: string; node: any; scope: Scope; start: number; line: number };
export type Ref = { node: any; name: string; binding: Binding | null; write: boolean; shorthand: boolean; scope: Scope };
export type Dupe = { name: string; first: Binding; second: Binding };

export function parse(src: string) {
  return acorn.parse(src, { ecmaVersion: "latest", sourceType: "module", locations: true }) as any;
}

export function analyse(src: string) {
  const ast = parse(src);
  const refs: Ref[] = [];
  const bindings: Binding[] = [];
  const dupes: Dupe[] = [];
  const scopes: Scope[] = [];
  const scopeOf = new Map<any, Scope>();

  const newScope = (parent: Scope | null, node: any, isFunction: boolean): Scope => {
    const s = { parent, names: new Map(), node, isFunction, depth: parent ? parent.depth + 1 : 0 };
    scopes.push(s);
    scopeOf.set(node, s);
    return s;
  };
  const declare = (s: Scope, id: any, kind: string) => {
    const prev = s.names.get(id.name);
    const b: Binding = { name: id.name, kind, node: id, scope: s, start: id.start, line: id.loc.start.line };
    if (prev) {
      if (prev.start === id.start) return;
      dupes.push({ name: id.name, first: prev, second: b });
      if (kind === "var" && prev.kind === "var") return;
    }
    s.names.set(id.name, b);
    bindings.push(b);
  };
  const patternIds = (p: any, out: any[] = []) => {
    if (!p) return out;
    if (p.type === "Identifier") out.push(p);
    else if (p.type === "ObjectPattern") for (const q of p.properties) patternIds(q.type === "RestElement" ? q.argument : q.value, out);
    else if (p.type === "ArrayPattern") for (const q of p.elements) patternIds(q, out);
    else if (p.type === "AssignmentPattern") patternIds(p.left, out);
    else if (p.type === "RestElement") patternIds(p.argument, out);
    return out;
  };
  const hoistLexical = (stmts: any[], s: Scope) => {
    for (let st of stmts) {
      if ((st.type === "ExportNamedDeclaration" || st.type === "ExportDefaultDeclaration") && st.declaration) st = st.declaration;
      if (st.type === "VariableDeclaration" && st.kind !== "var") for (const d of st.declarations) for (const id of patternIds(d.id)) declare(s, id, st.kind);
      else if (st.type === "FunctionDeclaration" && st.id) declare(s, st.id, "function");
      else if (st.type === "ClassDeclaration" && st.id) declare(s, st.id, "class");
      else if (st.type === "ImportDeclaration") for (const sp of st.specifiers) declare(s, sp.local, "import");
    }
  };
  const hoistVars = (node: any, s: Scope) => {
    const visit = (n: any) => {
      if (!n || typeof n.type !== "string") return;
      if (/Function/.test(n.type)) return;
      if (n.type === "VariableDeclaration" && n.kind === "var") for (const d of n.declarations) for (const id of patternIds(d.id)) declare(s, id, "var");
      for (const k in n) {
        if (k === "loc") continue;
        const v = n[k];
        if (Array.isArray(v)) v.forEach(visit);
        else if (v && typeof v.type === "string") visit(v);
      }
    };
    visit(node);
  };
  const lookup = (s: Scope | null, name: string): Binding | null => {
    for (let c = s; c; c = c.parent) { const b = c.names.get(name); if (b) return b; }
    return null;
  };
  const ref = (id: any, s: Scope, write = false, shorthand = false) => refs.push({ node: id, name: id.name, binding: lookup(s, id.name), write, shorthand, scope: s });

  // a binding pattern: names are declared elsewhere, only default values are expressions
  const bindPattern = (p: any, s: Scope) => {
    if (!p) return;
    if (p.type === "ObjectPattern") for (const q of p.properties) { if (q.type === "RestElement") bindPattern(q.argument, s); else { if (q.computed) expr(q.key, s); bindPattern(q.value, s); } }
    else if (p.type === "ArrayPattern") for (const q of p.elements) bindPattern(q, s);
    else if (p.type === "AssignmentPattern") { bindPattern(p.left, s); expr(p.right, s); }
    else if (p.type === "RestElement") bindPattern(p.argument, s);
  };
  // an assignment target: names are references that get written
  const assignPattern = (p: any, s: Scope) => {
    if (!p) return;
    if (p.type === "Identifier") ref(p, s, true);
    else if (p.type === "MemberExpression") expr(p, s);
    else if (p.type === "ObjectPattern") for (const q of p.properties) { if (q.type === "RestElement") assignPattern(q.argument, s); else { if (q.computed) expr(q.key, s); assignPattern(q.value, s); } }
    else if (p.type === "ArrayPattern") for (const q of p.elements) assignPattern(q, s);
    else if (p.type === "AssignmentPattern") { assignPattern(p.left, s); expr(p.right, s); }
    else if (p.type === "RestElement") assignPattern(p.argument, s);
  };
  const fn = (n: any, s: Scope) => {
    const fs = newScope(s, n, true);
    if (n.type === "FunctionExpression" && n.id) declare(fs, n.id, "fname");
    for (const p of n.params) for (const id of patternIds(p)) declare(fs, id, "param");
    for (const p of n.params) bindPattern(p, fs);
    if (n.body.type === "BlockStatement") {
      hoistVars(n.body, fs);
      hoistLexical(n.body.body, fs);
      scopeOf.set(n.body, fs);
      for (const st of n.body.body) expr(st, fs);
    } else expr(n.body, fs);
  };
  const expr = (n: any, s: Scope): void => {
    if (!n || typeof n.type !== "string") return;
    switch (n.type) {
      case "Identifier": ref(n, s); return;
      case "FunctionDeclaration": case "FunctionExpression": case "ArrowFunctionExpression": fn(n, s); return;
      case "ClassDeclaration": case "ClassExpression": {
        let cs = s;
        if (n.type === "ClassExpression" && n.id) { cs = newScope(s, n, false); declare(cs, n.id, "class"); }
        expr(n.superClass, cs);
        for (const m of n.body.body) { if (m.computed) expr(m.key, cs); expr(m.value, cs); }
        return;
      }
      case "BlockStatement": case "StaticBlock": {
        const bs = newScope(s, n, false);
        hoistLexical(n.body, bs);
        for (const st of n.body) expr(st, bs);
        return;
      }
      case "ForStatement": case "ForInStatement": case "ForOfStatement": {
        const head = n.type === "ForStatement" ? n.init : n.left;
        let ls = s;
        if (head && head.type === "VariableDeclaration" && head.kind !== "var") { ls = newScope(s, n, false); hoistLexical([head], ls); }
        if (n.type === "ForStatement") { expr(n.init, ls); expr(n.test, ls); expr(n.update, ls); }
        else { if (head.type === "VariableDeclaration") expr(head, ls); else assignPattern(head, ls); expr(n.right, ls); }
        expr(n.body, ls);
        return;
      }
      case "SwitchStatement": {
        expr(n.discriminant, s);
        const ss = newScope(s, n, false);
        hoistLexical(n.cases.flatMap((c: any) => c.consequent), ss);
        for (const c of n.cases) { expr(c.test, ss); for (const st of c.consequent) expr(st, ss); }
        return;
      }
      case "CatchClause": {
        const cs = newScope(s, n, false);
        if (n.param) { for (const id of patternIds(n.param)) declare(cs, id, "catch"); bindPattern(n.param, cs); }
        expr(n.body, cs);
        return;
      }
      case "VariableDeclaration":
        for (const d of n.declarations) { bindPattern(d.id, s); expr(d.init, s); }
        return;
      case "MemberExpression": expr(n.object, s); if (n.computed) expr(n.property, s); return;
      case "Property":
        if (n.computed) expr(n.key, s);
        if (n.shorthand && n.value.type === "Identifier") ref(n.value, s, false, true);
        else expr(n.value, s);
        return;
      case "MethodDefinition": case "PropertyDefinition": if (n.computed) expr(n.key, s); expr(n.value, s); return;
      case "AssignmentExpression": assignPattern(n.left, s); expr(n.right, s); return;
      case "UpdateExpression": if (n.argument.type === "Identifier") ref(n.argument, s, true); else expr(n.argument, s); return;
      case "LabeledStatement": expr(n.body, s); return;
      case "BreakStatement": case "ContinueStatement": return;
      case "ImportDeclaration": return;
      case "ExportNamedDeclaration":
        if (n.declaration) expr(n.declaration, s);
        else if (!n.source) for (const sp of n.specifiers) ref(sp.local, s);
        return;
      case "ExportDefaultDeclaration": expr(n.declaration, s); return;
      case "MetaProperty": return;
      default:
        for (const k in n) {
          if (k === "loc" || k === "type" || k === "start" || k === "end") continue;
          const v = n[k];
          if (Array.isArray(v)) for (const c of v) expr(c, s);
          else if (v && typeof v.type === "string") expr(v, s);
        }
    }
  };

  const top = newScope(null, ast, true);
  hoistVars(ast, top);
  hoistLexical(ast.body, top);
  for (const st of ast.body) expr(st, top);
  return { ast, refs, bindings, dupes, scopes, scopeOf, top };
}
