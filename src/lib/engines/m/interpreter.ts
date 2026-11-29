/**
 * A teaching interpreter for Power Query M. It covers the language core
 * (let/in, records, lists, tables, each/_, functions, if/then/else,
 * try/otherwise, lazy evaluation) and the library functions used in everyday
 * Power BI data preparation.
 */
import { TABLES, parseIso } from "@/lib/data/model";

export class MError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MError";
  }
}

// --------------------------------------------------------------------------
// Values
// --------------------------------------------------------------------------

/** A cell whose value is an error (e.g. "n/a" changed to a number). Reading it raises the error, as in Power Query. */
export class MErrorCell {
  constructor(public message: string) {}
}

/** Run a per-cell computation; an M error becomes an error cell instead of failing the whole query. */
function cellSafe(f: () => MValue): MValue {
  try {
    return f();
  } catch (e) {
    if (e instanceof MError) return new MErrorCell(e.message) as unknown as MValue;
    throw e;
  }
}

export class MRecord {
  constructor(public names: string[], public values: MValue[]) {}
  get(n: string, optional = false): MValue {
    const i = this.names.indexOf(n);
    if (i < 0) {
      if (optional) return null;
      throw new MError(`The field '${n}' of the record wasn't found. Available fields: ${this.names.join(", ")}.`);
    }
    const v = this.values[i] as unknown;
    if (v instanceof MErrorCell) throw new MError(v.message);
    return this.values[i];
  }
  has(n: string) {
    return this.names.includes(n);
  }
}

export class MTable {
  constructor(public columns: string[], public rows: MValue[][]) {}
  colIndex(n: string) {
    const i = this.columns.indexOf(n);
    if (i < 0) throw new MError(`The column '${n}' of the table wasn't found. Columns: ${this.columns.join(", ")}.`);
    return i;
  }
  record(i: number) {
    return new MRecord(this.columns, this.rows[i]);
  }
}

export class MFunction {
  constructor(public fn: (args: MValue[]) => MValue, public arity: number, public name = "function") {}
}

export class MType {
  constructor(public name: string) {}
}

export class MDuration {
  constructor(public days: number) {}
}

export type MValue = null | number | string | boolean | Date | MDuration | MValue[] | MRecord | MTable | MFunction | MType;

// --------------------------------------------------------------------------
// Lexer
// --------------------------------------------------------------------------

type Tok = { t: "num" | "str" | "id" | "op" | "eof"; v: string; pos: number };

const M_OPS = ["=>", "<>", "<=", ">=", "..", "...", "=", "<", ">", "+", "-", "*", "/", "&", "(", ")", "[", "]", "{", "}", ",", ";", "?", "@", "!"];

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      const e = src.indexOf("*/", i + 2);
      i = e < 0 ? src.length : e + 2;
      continue;
    }
    const start = i;
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      if (c === "0" && /[xX]/.test(src[i + 1] ?? "")) {
        i += 2;
        while (/[0-9a-fA-F]/.test(src[i] ?? "")) i++;
      } else {
        while (/[0-9]/.test(src[i] ?? "")) i++;
        if (src[i] === "." && /[0-9]/.test(src[i + 1] ?? "")) {
          i++;
          while (/[0-9]/.test(src[i] ?? "")) i++;
        }
        if (/[eE]/.test(src[i] ?? "")) {
          i++;
          if (/[-+]/.test(src[i])) i++;
          while (/[0-9]/.test(src[i] ?? "")) i++;
        }
      }
      out.push({ t: "num", v: src.slice(start, i), pos: start });
      continue;
    }
    if (c === '"') {
      let s = "";
      i++;
      for (;;) {
        if (i >= src.length) throw new MError("A text value is missing its closing quote (\").");
        if (src[i] === '"') {
          if (src[i + 1] === '"') {
            s += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        if (src[i] === "#" && src[i + 1] === "(") {
          const e = src.indexOf(")", i);
          const code = src.slice(i + 2, e);
          if (code === "cr") s += "\r";
          else if (code === "lf") s += "\n";
          else if (code === "tab") s += "\t";
          else if (code === "cr,lf") s += "\r\n";
          else if (code === "#") s += "#";
          else s += String.fromCharCode(parseInt(code, 16));
          i = e + 1;
          continue;
        }
        s += src[i++];
      }
      out.push({ t: "str", v: s, pos: start });
      continue;
    }
    if (c === "#" && src[i + 1] === '"') {
      // Quoted identifier: #"Changed Type"
      i += 2;
      let s = "";
      for (;;) {
        if (i >= src.length) throw new MError("A quoted name #\"...\" is missing its closing quote.");
        if (src[i] === '"') {
          if (src[i + 1] === '"') {
            s += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        s += src[i++];
      }
      out.push({ t: "id", v: s, pos: start });
      continue;
    }
    if (c === "#" && /[a-z]/.test(src[i + 1] ?? "")) {
      i++;
      while (/[A-Za-z]/.test(src[i] ?? "")) i++;
      out.push({ t: "id", v: src.slice(start, i), pos: start });
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      // Dotted names like Table.SelectRows are one identifier.
      while (i < src.length && (/[A-Za-z0-9_]/.test(src[i]) || (src[i] === "." && /[A-Za-z_]/.test(src[i + 1] ?? "")))) i++;
      out.push({ t: "id", v: src.slice(start, i), pos: start });
      continue;
    }
    const op = [...M_OPS].sort((a, b) => b.length - a.length).find((o) => src.startsWith(o, i));
    if (op) {
      out.push({ t: "op", v: op, pos: start });
      i += op.length;
      continue;
    }
    throw new MError(`Unexpected character "${c}".`);
  }
  out.push({ t: "eof", v: "", pos: src.length });
  return out;
}

// --------------------------------------------------------------------------
// AST & parser
// --------------------------------------------------------------------------

type Node =
  | { k: "lit"; v: MValue }
  | { k: "id"; name: string }
  | { k: "let"; binds: [string, Node][]; body: Node }
  | { k: "if"; c: Node; t: Node; e: Node }
  | { k: "fn"; params: { name: string; optional: boolean }[]; body: Node }
  | { k: "each"; body: Node }
  | { k: "call"; f: Node; args: Node[] }
  | { k: "bin"; op: string; l: Node; r: Node }
  | { k: "un"; op: string; e: Node }
  | { k: "list"; items: (Node | { range: [Node, Node] })[] }
  | { k: "rec"; fields: [string, Node][] }
  | { k: "field"; target: Node | null; name: string; optional: boolean }
  | { k: "proj"; target: Node | null; names: string[]; optional: boolean }
  | { k: "item"; target: Node; index: Node; optional: boolean }
  | { k: "try"; e: Node; otherwise: Node | null }
  | { k: "error"; e: Node }
  | { k: "type"; name: string }
  | { k: "meta"; e: Node };

const RESERVED = new Set(["let", "in", "if", "then", "else", "each", "try", "otherwise", "error", "and", "or", "not", "as", "is", "meta", "type", "true", "false", "null", "section", "shared"]);

class Parser {
  i = 0;
  constructor(public t: Tok[]) {}
  peek(o = 0) {
    return this.t[Math.min(this.i + o, this.t.length - 1)];
  }
  next() {
    return this.t[this.i++];
  }
  isOp(v: string, o = 0) {
    const t = this.peek(o);
    return t.t === "op" && t.v === v;
  }
  isKw(v: string, o = 0) {
    const t = this.peek(o);
    return t.t === "id" && t.v === v;
  }
  expectOp(v: string) {
    const t = this.next();
    if (t.t !== "op" || t.v !== v) throw new MError(`Expected "${v}" but found ${desc(t)}.`);
  }
  expectKw(v: string) {
    const t = this.next();
    if (t.t !== "id" || t.v !== v) {
      const hint = v === "in" ? " Each step in a let block must end with a comma, except the last one, which is followed by 'in'." : "";
      throw new MError(`Expected "${v}" but found ${desc(t)}.${hint}`);
    }
  }

  expr(): Node {
    if (this.isKw("let")) return this.letExpr();
    if (this.isKw("if")) {
      this.next();
      const c = this.expr();
      this.expectKw("then");
      const t = this.expr();
      this.expectKw("else");
      return { k: "if", c, t, e: this.expr() };
    }
    if (this.isKw("each")) {
      this.next();
      return { k: "each", body: this.expr() };
    }
    if (this.isKw("try")) {
      this.next();
      const e = this.expr();
      if (this.isKw("otherwise")) {
        this.next();
        return { k: "try", e, otherwise: this.expr() };
      }
      return { k: "try", e, otherwise: null };
    }
    if (this.isKw("error")) {
      this.next();
      return { k: "error", e: this.expr() };
    }
    if (this.isOp("(") && this.looksLikeFunction()) return this.fnExpr();
    return this.or();
  }

  looksLikeFunction(): boolean {
    // ( ) =>   or  (x, y as number, optional z) =>
    let depth = 0;
    for (let j = this.i; j < this.t.length; j++) {
      const t = this.t[j];
      if (t.t === "op" && t.v === "(") depth++;
      else if (t.t === "op" && t.v === ")") {
        depth--;
        if (depth === 0) {
          const n = this.t[j + 1];
          if (n && n.t === "op" && n.v === "=>") return true;
          if (n && n.t === "id" && n.v === "as") return true;
          return false;
        }
      } else if (depth === 1 && !(t.t === "id" || (t.t === "op" && t.v === ","))) return false;
    }
    return false;
  }

  fnExpr(): Node {
    this.expectOp("(");
    const params: { name: string; optional: boolean }[] = [];
    while (!this.isOp(")")) {
      let optional = false;
      if (this.isKw("optional")) {
        this.next();
        optional = true;
      }
      const n = this.next();
      if (n.t !== "id") throw new MError(`Expected a parameter name, found ${desc(n)}.`);
      if (this.isKw("as")) {
        this.next();
        this.skipType();
      }
      params.push({ name: n.v, optional });
      if (this.isOp(",")) this.next();
    }
    this.expectOp(")");
    if (this.isKw("as")) {
      this.next();
      this.skipType();
    }
    this.expectOp("=>");
    return { k: "fn", params, body: this.expr() };
  }

  skipType() {
    if (this.isKw("nullable")) this.next();
    this.next();
  }

  letExpr(): Node {
    this.expectKw("let");
    const binds: [string, Node][] = [];
    for (;;) {
      const n = this.next();
      if (n.t !== "id") throw new MError(`Expected a step name, found ${desc(n)}.`);
      this.expectOp("=");
      binds.push([n.v, this.expr()]);
      if (this.isOp(",")) {
        this.next();
        if (this.isKw("in")) throw new MError("There's a comma after the last step. Remove the comma before 'in'.");
        continue;
      }
      break;
    }
    this.expectKw("in");
    return { k: "let", binds, body: this.expr() };
  }

  or(): Node {
    let l = this.and();
    while (this.isKw("or")) {
      this.next();
      l = { k: "bin", op: "or", l, r: this.and() };
    }
    return l;
  }
  and(): Node {
    let l = this.isExpr();
    while (this.isKw("and")) {
      this.next();
      l = { k: "bin", op: "and", l, r: this.isExpr() };
    }
    return l;
  }
  isExpr(): Node {
    let l = this.asExpr();
    while (this.isKw("is")) {
      this.next();
      if (this.isKw("nullable")) this.next();
      const t = this.next();
      l = { k: "bin", op: "is", l, r: { k: "type", name: t.v } };
    }
    return l;
  }
  asExpr(): Node {
    let l = this.cmp();
    while (this.isKw("as")) {
      this.next();
      this.skipType();
      l = { k: "meta", e: l };
    }
    return l;
  }
  cmp(): Node {
    let l = this.add();
    for (;;) {
      const t = this.peek();
      if (t.t === "op" && ["=", "<>", "<", ">", "<=", ">="].includes(t.v)) {
        this.next();
        l = { k: "bin", op: t.v, l, r: this.add() };
      } else return l;
    }
  }
  add(): Node {
    let l = this.mul();
    for (;;) {
      if (this.isOp("+") || this.isOp("-") || this.isOp("&")) {
        const op = this.next().v;
        l = { k: "bin", op, l, r: this.mul() };
      } else return l;
    }
  }
  mul(): Node {
    let l = this.unary();
    for (;;) {
      if (this.isOp("*") || this.isOp("/")) {
        const op = this.next().v;
        l = { k: "bin", op, l, r: this.unary() };
      } else return l;
    }
  }
  unary(): Node {
    if (this.isOp("-") || this.isOp("+")) {
      const op = this.next().v;
      return { k: "un", op, e: this.unary() };
    }
    if (this.isKw("not")) {
      this.next();
      return { k: "un", op: "not", e: this.unary() };
    }
    return this.postfix(this.primary());
  }

  postfix(n: Node): Node {
    for (;;) {
      if (this.isOp("(")) {
        this.next();
        const args: Node[] = [];
        while (!this.isOp(")")) {
          args.push(this.expr());
          if (this.isOp(",")) this.next();
          else break;
        }
        this.expectOp(")");
        n = { k: "call", f: n, args };
      } else if (this.isOp("{")) {
        this.next();
        const index = this.expr();
        this.expectOp("}");
        let optional = false;
        if (this.isOp("?")) {
          this.next();
          optional = true;
        }
        n = { k: "item", target: n, index, optional };
      } else if (this.isOp("[")) {
        const f = this.fieldAccess(n);
        n = f;
      } else return n;
    }
  }

  fieldAccess(target: Node | null): Node {
    this.expectOp("[");
    if (this.isOp("[")) {
      // projection [[a],[b]]
      const names: string[] = [];
      while (this.isOp("[")) {
        this.next();
        names.push(this.fieldName());
        this.expectOp("]");
        if (this.isOp(",")) this.next();
      }
      this.expectOp("]");
      let optional = false;
      if (this.isOp("?")) {
        this.next();
        optional = true;
      }
      return { k: "proj", target, names, optional };
    }
    const name = this.fieldName();
    this.expectOp("]");
    let optional = false;
    if (this.isOp("?")) {
      this.next();
      optional = true;
    }
    return { k: "field", target, name, optional };
  }

  /** Field names inside [ ] may contain spaces: [Order Date]. */
  fieldName(): string {
    const parts: string[] = [];
    while (!this.isOp("]") && !this.isOp("=") && this.peek().t !== "eof") {
      const t = this.next();
      if (t.t === "str") return t.v;
      parts.push(t.v);
    }
    return parts.join(" ");
  }

  primary(): Node {
    const t = this.peek();
    if (t.t === "num") {
      this.next();
      return { k: "lit", v: Number(t.v) };
    }
    if (t.t === "str") {
      this.next();
      return { k: "lit", v: t.v };
    }
    if (t.t === "op") {
      if (t.v === "(") {
        this.next();
        const e = this.expr();
        this.expectOp(")");
        return e;
      }
      if (t.v === "{") {
        this.next();
        const items: (Node | { range: [Node, Node] })[] = [];
        while (!this.isOp("}")) {
          const a = this.expr();
          if (this.isOp("..")) {
            this.next();
            items.push({ range: [a, this.expr()] });
          } else items.push(a);
          if (this.isOp(",")) this.next();
          else break;
        }
        this.expectOp("}");
        return { k: "list", items };
      }
      if (t.v === "[") {
        // Record literal or implicit field access on _
        if (this.isRecordLiteral()) {
          this.next();
          const fields: [string, Node][] = [];
          while (!this.isOp("]")) {
            const name = this.fieldName();
            this.expectOp("=");
            fields.push([name, this.expr()]);
            if (this.isOp(",")) this.next();
            else break;
          }
          this.expectOp("]");
          return { k: "rec", fields };
        }
        return this.fieldAccess(null);
      }
      if (t.v === "@") {
        this.next();
        return this.primary();
      }
    }
    if (t.t === "id") {
      this.next();
      if (t.v === "true") return { k: "lit", v: true };
      if (t.v === "false") return { k: "lit", v: false };
      if (t.v === "null") return { k: "lit", v: null };
      if (t.v === "type") {
        if (this.isKw("table") && this.isOp("[", 1)) {
          this.next();
          let depth = 0;
          do {
            const x = this.next();
            if (x.t === "op" && x.v === "[") depth++;
            if (x.t === "op" && x.v === "]") depth--;
          } while (depth > 0);
          return { k: "type", name: "table" };
        }
        if (this.isKw("nullable")) this.next();
        const n = this.next();
        return { k: "type", name: n.v };
      }
      if (RESERVED.has(t.v)) throw new MError(`Unexpected keyword "${t.v}".`);
      return { k: "id", name: t.v };
    }
    throw new MError(`Unexpected ${desc(t)}.`);
  }

  isRecordLiteral(): boolean {
    // [ name = ...   (look for '=' before ']' at depth 1)
    if (this.isOp("]", 1)) return true; // []
    let depth = 0;
    for (let j = this.i; j < this.t.length; j++) {
      const t = this.t[j];
      if (t.t === "op" && (t.v === "[" || t.v === "(" || t.v === "{")) depth++;
      else if (t.t === "op" && (t.v === "]" || t.v === ")" || t.v === "}")) {
        depth--;
        if (depth === 0) return false;
      } else if (depth === 1 && t.t === "op" && t.v === "=") return true;
    }
    return false;
  }
}

function desc(t: Tok) {
  if (t.t === "eof") return "the end of the code";
  if (t.t === "str") return `the text "${t.v}"`;
  return `"${t.v}"`;
}

export function parseM(src: string): Node {
  const p = new Parser(lex(src));
  const n = p.expr();
  if (p.peek().t !== "eof") throw new MError(`Unexpected ${desc(p.peek())} after the end of the expression. Did you forget a comma between steps?`);
  return n;
}

// --------------------------------------------------------------------------
// Evaluation
// --------------------------------------------------------------------------

class Env {
  thunks = new Map<string, () => MValue>();
  cache = new Map<string, MValue>();
  busy = new Set<string>();
  constructor(public parent: Env | null) {}
  lookup(name: string): MValue {
    if (this.cache.has(name)) return this.cache.get(name)!;
    const th = this.thunks.get(name);
    if (th) {
      if (this.busy.has(name)) throw new MError(`The step '${name}' refers to itself.`);
      this.busy.add(name);
      try {
        const v = th();
        this.cache.set(name, v);
        return v;
      } finally {
        this.busy.delete(name);
      }
    }
    if (this.parent) return this.parent.lookup(name);
    throw new MError(`The name '${name}' wasn't recognized. Make sure it's spelled correctly${/^[A-Z][a-z]+\./.test(name) ? " — this library function may not be available in the practice engine" : ""}.`);
  }
  has(name: string): boolean {
    return this.thunks.has(name) || this.cache.has(name) || (this.parent?.has(name) ?? false);
  }
  set(name: string, v: MValue) {
    this.cache.set(name, v);
  }
}

let steps = 0;
const MAX_STEPS = 3_000_000;

function evalNode(n: Node, env: Env): MValue {
  if (++steps > MAX_STEPS) throw new MError("This query is taking too long.");
  switch (n.k) {
    case "lit":
      return n.v;
    case "type":
      return new MType(n.name);
    case "meta":
      return evalNode(n.e, env);
    case "id":
      return env.lookup(n.name);
    case "let": {
      const e = new Env(env);
      for (const [name, b] of n.binds) {
        if (e.thunks.has(name)) throw new MError(`The step name '${name}' is used twice.`);
        e.thunks.set(name, () => evalNode(b, e));
      }
      return evalNode(n.body, e);
    }
    case "if": {
      const c = evalNode(n.c, env);
      if (typeof c !== "boolean") throw new MError(`if needs a true/false condition, but got ${show(c)}.`);
      return c ? evalNode(n.t, env) : evalNode(n.e, env);
    }
    case "fn":
      return new MFunction((args) => {
        const e = new Env(env);
        n.params.forEach((p, i) => {
          if (i >= args.length && !p.optional) throw new MError(`The function expects ${n.params.filter((x) => !x.optional).length} argument(s).`);
          e.set(p.name, args[i] ?? null);
        });
        return evalNode(n.body, e);
      }, n.params.length);
    case "each":
      return new MFunction((args) => {
        const e = new Env(env);
        e.set("_", args[0] ?? null);
        return evalNode(n.body, e);
      }, 1);
    case "call": {
      const f = evalNode(n.f, env);
      if (!(f instanceof MFunction)) throw new MError(`${show(f)} isn't a function, so it can't be called with ( ).`);
      return f.fn(n.args.map((a) => evalNode(a, env)));
    }
    case "un": {
      const v = evalNode(n.e, env);
      if (n.op === "not") {
        if (typeof v !== "boolean") throw new MError("not needs a logical value.");
        return !v;
      }
      if (v === null) return null;
      if (typeof v !== "number") throw new MError(`Can't apply ${n.op} to ${show(v)}.`);
      return n.op === "-" ? -v : v;
    }
    case "bin":
      return binary(n, env);
    case "list": {
      const out: MValue[] = [];
      for (const it of n.items) {
        if ("range" in it) {
          const a = evalNode(it.range[0], env);
          const b = evalNode(it.range[1], env);
          if (typeof a !== "number" || typeof b !== "number") throw new MError("A list range like {1..5} needs numbers.");
          for (let x = a; x <= b; x++) out.push(x);
        } else out.push(evalNode(it, env));
      }
      return out;
    }
    case "rec": {
      const e = new Env(env);
      const names = n.fields.map(([k]) => k);
      for (const [k, v] of n.fields) e.thunks.set(k, () => evalNode(v, e));
      return new MRecord(names, names.map((k) => e.lookup(k)));
    }
    case "field": {
      const target = n.target ? evalNode(n.target, env) : env.lookup("_");
      if (target instanceof MRecord) return target.get(n.name, n.optional);
      if (target instanceof MTable) {
        const i = target.columns.indexOf(n.name);
        if (i < 0) {
          if (n.optional) return null;
          target.colIndex(n.name);
        }
        return target.rows.map((r) => r[i]);
      }
      if (target === null && n.optional) return null;
      throw new MError(`Can't read the field [${n.name}] from ${show(target)}.`);
    }
    case "proj": {
      const target = n.target ? evalNode(n.target, env) : env.lookup("_");
      if (target instanceof MRecord) return new MRecord(n.names, n.names.map((x) => target.get(x, n.optional)));
      if (target instanceof MTable) return selectColumns(target, n.names);
      throw new MError("Projection [[...]] needs a record or a table.");
    }
    case "item": {
      const target = evalNode(n.target, env);
      const idx = evalNode(n.index, env);
      if (Array.isArray(target)) {
        if (typeof idx !== "number") throw new MError("A list position must be a number, e.g. MyList{0}.");
        if (idx < 0 || idx >= target.length) {
          if (n.optional) return null;
          throw new MError(`There weren't enough elements in the list for position {${idx}} (it has ${target.length}; positions start at 0).`);
        }
        return target[idx];
      }
      if (target instanceof MTable) {
        if (typeof idx === "number") {
          if (idx < 0 || idx >= target.rows.length) {
            if (n.optional) return null;
            throw new MError(`The table has ${target.rows.length} rows; row {${idx}} doesn't exist (rows start at 0).`);
          }
          return target.record(idx);
        }
        if (idx instanceof MRecord) {
          const hits = target.rows.map((_, i) => target.record(i)).filter((r) => idx.names.every((k, j) => equals(r.get(k), idx.values[j])));
          if (hits.length === 1) return hits[0];
          if (n.optional && hits.length === 0) return null;
          throw new MError(hits.length === 0 ? "No row matched the lookup." : "More than one row matched the lookup.");
        }
      }
      throw new MError(`Can't use {${show(idx)}} on ${show(target)}.`);
    }
    case "try": {
      try {
        const v = evalNode(n.e, env);
        if (n.otherwise) return v;
        return new MRecord(["HasError", "Value"], [false, v]);
      } catch (err) {
        if (!(err instanceof MError) || /too long/.test(err.message)) throw err;
        if (n.otherwise) return evalNode(n.otherwise, env);
        return new MRecord(["HasError", "Error"], [true, new MRecord(["Reason", "Message"], ["Expression.Error", err.message])]);
      }
    }
    case "error": {
      const v = evalNode(n.e, env);
      throw new MError(v instanceof MRecord ? String(v.get("Message", true) ?? v.get("Reason", true)) : String(v));
    }
  }
}

function binary(n: Node & { k: "bin" }, env: Env): MValue {
  if (n.op === "and") {
    const l = evalNode(n.l, env);
    if (l === false) return false;
    const r = evalNode(n.r, env);
    if (typeof l !== "boolean" || typeof r !== "boolean") throw new MError("and needs logical values on both sides.");
    return r;
  }
  if (n.op === "or") {
    const l = evalNode(n.l, env);
    if (l === true) return true;
    const r = evalNode(n.r, env);
    if (typeof l !== "boolean" || typeof r !== "boolean") throw new MError("or needs logical values on both sides.");
    return r;
  }
  const l = evalNode(n.l, env);
  if (n.op === "is") return isType(l, (n.r as { name: string }).name);
  const r = evalNode(n.r, env);
  switch (n.op) {
    case "=":
      return equals(l, r);
    case "<>":
      return !equals(l, r);
    case "<":
    case ">":
    case "<=":
    case ">=": {
      if (l === null || r === null) return null;
      const c = cmp(l, r);
      return n.op === "<" ? c < 0 : n.op === ">" ? c > 0 : n.op === "<=" ? c <= 0 : c >= 0;
    }
    case "&": {
      if (l === null || r === null) return null;
      if (typeof l === "string" && typeof r === "string") return l + r;
      if (Array.isArray(l) && Array.isArray(r)) return [...l, ...r];
      if (l instanceof MRecord && r instanceof MRecord) {
        const names = [...l.names];
        const vals = [...l.values];
        r.names.forEach((k, i) => {
          const j = names.indexOf(k);
          if (j >= 0) vals[j] = r.values[i];
          else {
            names.push(k);
            vals.push(r.values[i]);
          }
        });
        return new MRecord(names, vals);
      }
      if (l instanceof MTable && r instanceof MTable) return combineTables([l, r]);
      throw new MError(`We cannot apply operator & to types ${typeName(l)} and ${typeName(r)}. To join text with a number, convert it first: Number.ToText(x) or Text.From(x).`);
    }
    case "+":
    case "-":
    case "*":
    case "/": {
      if (l === null || r === null) return null;
      if (l instanceof Date && r instanceof MDuration) return new Date(l.getTime() + (n.op === "-" ? -1 : 1) * r.days * 86400000);
      if (l instanceof Date && r instanceof Date && n.op === "-") return new MDuration(Math.round((l.getTime() - r.getTime()) / 86400000));
      if (l instanceof MDuration && r instanceof MDuration) return new MDuration(n.op === "-" ? l.days - r.days : l.days + r.days);
      if (typeof l !== "number" || typeof r !== "number") {
        throw new MError(`We cannot apply operator ${n.op} to types ${typeName(l)} and ${typeName(r)}.${typeof l === "string" || typeof r === "string" ? " Text must be converted first, e.g. Number.From([Amount]) — or use & to join text." : ""}`);
      }
      if (n.op === "+") return l + r;
      if (n.op === "-") return l - r;
      if (n.op === "*") return l * r;
      return l / r;
    }
  }
  throw new MError(`Unknown operator ${n.op}`);
}

// --------------------------------------------------------------------------
// Value helpers
// --------------------------------------------------------------------------

export function typeName(v: MValue): string {
  if (v === null) return "Null";
  if (typeof v === "number") return "Number";
  if (typeof v === "string") return "Text";
  if (typeof v === "boolean") return "Logical";
  if (v instanceof Date) return "Date";
  if (v instanceof MDuration) return "Duration";
  if (Array.isArray(v)) return "List";
  if (v instanceof MRecord) return "Record";
  if (v instanceof MTable) return "Table";
  if (v instanceof MFunction) return "Function";
  return "Type";
}

function isType(v: MValue, t: string): boolean {
  const n = t.toLowerCase();
  if (n === "any") return true;
  if (n === "null") return v === null;
  if (n === "number") return typeof v === "number";
  if (n === "text") return typeof v === "string";
  if (n === "logical") return typeof v === "boolean";
  if (n === "date" || n === "datetime") return v instanceof Date;
  if (n === "list") return Array.isArray(v);
  if (n === "record") return v instanceof MRecord;
  if (n === "table") return v instanceof MTable;
  if (n === "function") return v instanceof MFunction;
  return false;
}

export function show(v: MValue): string {
  if (v === null) return "null";
  if (typeof v === "string") return `"${v}"`;
  if (v instanceof Date) return `#date(${v.getUTCFullYear()}, ${v.getUTCMonth() + 1}, ${v.getUTCDate()})`;
  if (Array.isArray(v)) return `a list`;
  if (v instanceof MRecord) return "a record";
  if (v instanceof MTable) return "a table";
  if (v instanceof MFunction) return "a function";
  return String(v);
}

function equals(a: MValue, b: MValue): boolean {
  if (a === null || b === null) return a === b;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof MDuration && b instanceof MDuration) return a.days === b.days;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => equals(x, b[i]));
  if (a instanceof MRecord && b instanceof MRecord) return a.names.length === b.names.length && a.names.every((k) => b.has(k) && equals(a.get(k), b.get(k)));
  return a === b;
}

function cmp(a: MValue, b: MValue): number {
  if (a === null && b === null) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (a instanceof MDuration && b instanceof MDuration) return a.days - b.days;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  throw new MError(`We cannot compare ${typeName(a)} with ${typeName(b)}.`);
}

const asNum = (v: MValue, what = "value"): number => {
  if ((v as unknown) instanceof MErrorCell) throw new MError((v as unknown as MErrorCell).message);
  if (typeof v !== "number") throw new MError(`Expected a number for ${what}, got ${show(v)}.`);
  return v;
};
const asText = (v: MValue, what = "value"): string => {
  if ((v as unknown) instanceof MErrorCell) throw new MError((v as unknown as MErrorCell).message);
  if (typeof v !== "string") throw new MError(`Expected text for ${what}, got ${show(v)}. Convert with Text.From() first.`);
  return v;
};
const asTable = (v: MValue, fn: string): MTable => {
  if (!(v instanceof MTable)) throw new MError(`${fn} expects a table as its first argument, got ${show(v)}.`);
  return v;
};
const asList = (v: MValue, fn: string): MValue[] => {
  if (!Array.isArray(v)) throw new MError(`${fn} expects a list, got ${show(v)}. Lists are written with braces: {"a", "b"}.`);
  return v;
};
const asFn = (v: MValue, fn: string): MFunction => {
  if (!(v instanceof MFunction)) throw new MError(`${fn} expects a function here — usually written as: each <expression>.`);
  return v;
};
const names = (v: MValue): string[] => (typeof v === "string" ? [v] : asList(v, "column list").map((x) => asText(x, "column name")));

function call(f: MFunction, ...args: MValue[]) {
  return f.fn(args);
}

function selectColumns(t: MTable, cols: string[]): MTable {
  const idx = cols.map((c) => t.colIndex(c));
  return new MTable(cols, t.rows.map((r) => idx.map((i) => r[i])));
}

function combineTables(ts: MTable[]): MTable {
  const cols: string[] = [];
  for (const t of ts) for (const c of t.columns) if (!cols.includes(c)) cols.push(c);
  const rows: MValue[][] = [];
  for (const t of ts) for (const r of t.rows) rows.push(cols.map((c) => (t.columns.includes(c) ? r[t.columns.indexOf(c)] : null)));
  return new MTable(cols, rows);
}

function toText(v: MValue): string {
  if (v === null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(Math.round(v * 1e10) / 1e10);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (v instanceof Date) return `${v.getUTCMonth() + 1}/${v.getUTCDate()}/${v.getUTCFullYear()}`;
  throw new MError(`Can't convert ${show(v)} to text.`);
}

function toNumber(v: MValue): MValue {
  if (v === null) return null;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") {
    const s = v.trim().replace(/,/g, "");
    if (s === "" || isNaN(Number(s))) throw new MError(`We couldn't convert to Number: "${v}".`);
    return Number(s);
  }
  if (v instanceof Date) return v.getTime() / 86400000 + 25569;
  throw new MError(`Can't convert ${show(v)} to a number.`);
}

function toDate(v: MValue): MValue {
  if (v === null) return null;
  if (v instanceof Date) return v;
  if (typeof v === "number") return new Date(Math.round((v - 25569) * 86400000));
  if (typeof v === "string") {
    const s = v.trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return new Date(Date.UTC(+m[3], +m[1] - 1, +m[2]));
    throw new MError(`We couldn't parse the input provided as a Date value: "${v}".`);
  }
  throw new MError(`Can't convert ${show(v)} to a date.`);
}

function convertType(v: MValue, t: MValue): MValue {
  if (!(t instanceof MType)) return v;
  const n = t.name.toLowerCase();
  if (n === "number" || n === "int64.type" || n === "currency.type" || n === "percentage.type" || n === "decimal.type" || n === "double.type") {
    const x = toNumber(v);
    if (x === null) return null;
    return n === "int64.type" ? Math.round(x as number) : x;
  }
  if (n === "text") return v === null ? null : toText(v);
  if (n === "date" || n === "datetime") return toDate(v);
  if (n === "logical") {
    if (v === null || typeof v === "boolean") return v;
    if (typeof v === "string") {
      if (v.toLowerCase() === "true") return true;
      if (v.toLowerCase() === "false") return false;
    }
    if (typeof v === "number") return v !== 0;
    throw new MError(`We couldn't convert to Logical: ${show(v)}.`);
  }
  return v;
}

function addMonths(d: Date, n: number) {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last)));
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function formatDate(d: Date, fmt: string): string {
  return fmt.replace(/yyyy|yy|MMMM|MMM|MM|M|dddd|ddd|dd|d/g, (tk) => {
    switch (tk) {
      case "yyyy":
        return String(d.getUTCFullYear());
      case "yy":
        return String(d.getUTCFullYear()).slice(2);
      case "MMMM":
        return MONTHS[d.getUTCMonth()];
      case "MMM":
        return MONTHS[d.getUTCMonth()].slice(0, 3);
      case "MM":
        return String(d.getUTCMonth() + 1).padStart(2, "0");
      case "M":
        return String(d.getUTCMonth() + 1);
      case "dddd":
        return DAYS[d.getUTCDay()];
      case "ddd":
        return DAYS[d.getUTCDay()].slice(0, 3);
      case "dd":
        return String(d.getUTCDate()).padStart(2, "0");
      default:
        return String(d.getUTCDate());
    }
  });
}

function aggregate(kind: string, list: MValue[]): MValue {
  const vals = list.filter((v) => v !== null);
  if (kind === "count") return list.length;
  if (kind === "nonnull") return vals.length;
  if (vals.length === 0) return null;
  if (kind === "min" || kind === "max") return vals.reduce((a, b) => (kind === "min" ? (cmp(a, b) <= 0 ? a : b) : cmp(a, b) >= 0 ? a : b));
  const nums = vals.map((v) => asNum(v, "list item"));
  if (kind === "sum") return nums.reduce((a, b) => a + b, 0);
  if (kind === "avg") return nums.reduce((a, b) => a + b, 0) / nums.length;
  if (kind === "median") {
    const s = [...nums].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  return null;
}

function sortSpec(spec: MValue): { col: string | MFunction; desc: boolean }[] {
  const one = (x: MValue): { col: string | MFunction; desc: boolean } => {
    if (typeof x === "string") return { col: x, desc: false };
    if (x instanceof MFunction) return { col: x, desc: false };
    if (Array.isArray(x)) {
      const c = x[0];
      return { col: typeof c === "string" ? c : asFn(c, "Table.Sort"), desc: x[1] === 1 };
    }
    throw new MError('Table.Sort expects {{"Column", Order.Ascending}} or {"Column"}.');
  };
  if (typeof spec === "string") return [one(spec)];
  const l = asList(spec, "Table.Sort");
  if (l.length && (typeof l[1] === "number") && typeof l[0] === "string") return [one(l)];
  return l.map(one);
}

// --------------------------------------------------------------------------
// Library
// --------------------------------------------------------------------------

type Lib = Record<string, (...a: MValue[]) => MValue>;

const L: Lib = {
  // ---- Table
  "Table.SelectRows": (t, f) => {
    const tb = asTable(t, "Table.SelectRows");
    const fn = asFn(f, "Table.SelectRows");
    return new MTable(tb.columns, tb.rows.filter((_, i) => {
      const v = call(fn, tb.record(i));
      if (v === null) return false;
      if (typeof v !== "boolean") throw new MError("The condition in Table.SelectRows must return true or false.");
      return v;
    }));
  },
  "Table.AddColumn": (t, name, f, _type) => {
    const tb = asTable(t, "Table.AddColumn");
    const n = asText(name, "the new column name");
    if (tb.columns.includes(n)) throw new MError(`The field '${n}' already exists in the record.`);
    const fn = asFn(f, "Table.AddColumn");
    return new MTable([...tb.columns, n], tb.rows.map((r, i) => [...r, cellSafe(() => convertType(call(fn, tb.record(i)), _type ?? null))]));
  },
  "Table.RemoveColumns": (t, cols, missing) => {
    const tb = asTable(t, "Table.RemoveColumns");
    const rm = names(cols);
    if (missing === null || missing === undefined) rm.forEach((c) => tb.colIndex(c));
    const keep = tb.columns.filter((c) => !rm.includes(c));
    return selectColumns(tb, keep);
  },
  "Table.SelectColumns": (t, cols) => selectColumns(asTable(t, "Table.SelectColumns"), names(cols)),
  "Table.ReorderColumns": (t, cols) => {
    const tb = asTable(t, "Table.ReorderColumns");
    const order = names(cols);
    const rest = tb.columns.filter((c) => !order.includes(c));
    return selectColumns(tb, [...order, ...rest]);
  },
  "Table.RenameColumns": (t, pairs) => {
    const tb = asTable(t, "Table.RenameColumns");
    let list = asList(pairs, "Table.RenameColumns");
    if (list.length === 2 && typeof list[0] === "string") list = [list];
    const cols = [...tb.columns];
    for (const p of list) {
      const [from, to] = asList(p, "Table.RenameColumns").map((x) => asText(x));
      cols[tb.colIndex(from)] = to;
    }
    return new MTable(cols, tb.rows);
  },
  "Table.DuplicateColumn": (t, col, newName) => {
    const tb = asTable(t, "Table.DuplicateColumn");
    const i = tb.colIndex(asText(col));
    return new MTable([...tb.columns, asText(newName)], tb.rows.map((r) => [...r, r[i]]));
  },
  "Table.TransformColumnTypes": (t, specs) => {
    const tb = asTable(t, "Table.TransformColumnTypes");
    let list = asList(specs, "Table.TransformColumnTypes");
    if (list.length === 2 && typeof list[0] === "string") list = [list];
    let rows = tb.rows.map((r) => [...r]);
    for (const s of list) {
      const [col, type] = asList(s, "Table.TransformColumnTypes");
      const i = tb.colIndex(asText(col));
      rows = rows.map((r) => {
        const cur = r[i];
        // Changing the type of an empty text cell gives null, as in Power Query.
        r[i] = (cur as unknown) instanceof MErrorCell ? cur : cur === "" && type instanceof MType && type.name.toLowerCase() !== "text" ? null : cellSafe(() => convertType(cur, type));
        return r;
      });
    }
    return new MTable(tb.columns, rows);
  },
  "Table.TransformColumns": (t, specs) => {
    const tb = asTable(t, "Table.TransformColumns");
    let list = asList(specs, "Table.TransformColumns");
    if (list.length >= 2 && typeof list[0] === "string") list = [list];
    const rows = tb.rows.map((r) => [...r]);
    for (const s of list) {
      const [col, f, type] = asList(s, "Table.TransformColumns");
      const i = tb.colIndex(asText(col));
      const fn = asFn(f, "Table.TransformColumns");
      for (const r of rows) {
        const cur = r[i];
        r[i] = cellSafe(() => convertType(call(fn, cur), type ?? null));
      }
    }
    return new MTable(tb.columns, rows);
  },
  "Table.ReplaceValue": (t, oldV, newV, replacer, cols) => {
    const tb = asTable(t, "Table.ReplaceValue");
    const fn = asFn(replacer, "Table.ReplaceValue");
    const idx = names(cols).map((c) => tb.colIndex(c));
    return new MTable(tb.columns, tb.rows.map((r) => r.map((v, i) => (idx.includes(i) ? call(fn, v, oldV, newV) : v))));
  },
  "Table.Group": (t, keys, aggs) => {
    const tb = asTable(t, "Table.Group");
    const keyCols = names(keys);
    const ki = keyCols.map((c) => tb.colIndex(c));
    let aggList = asList(aggs, "Table.Group");
    if (aggList.length >= 2 && typeof aggList[0] === "string") aggList = [aggList];
    const groups = new Map<string, { key: MValue[]; rows: MValue[][] }>();
    for (const r of tb.rows) {
      const key = ki.map((i) => r[i]);
      const k = JSON.stringify(key.map((v) => (v instanceof Date ? v.getTime() : v)));
      if (!groups.has(k)) groups.set(k, { key, rows: [] });
      groups.get(k)!.rows.push(r);
    }
    const aggNames = aggList.map((a) => asText(asList(a, "Table.Group")[0], "aggregate name"));
    const rows = [...groups.values()].map((g) => {
      const sub = new MTable(tb.columns, g.rows);
      return [...g.key, ...aggList.map((a) => call(asFn(asList(a, "Table.Group")[1], "Table.Group"), sub))];
    });
    return new MTable([...keyCols, ...aggNames], rows);
  },
  "Table.Sort": (t, spec) => {
    const tb = asTable(t, "Table.Sort");
    const specs = sortSpec(spec);
    const rows = tb.rows.map((r, i) => ({ r, i }));
    rows.sort((a, b) => {
      for (const s of specs) {
        const va = typeof s.col === "string" ? a.r[tb.colIndex(s.col)] : call(s.col, tb.record(a.i));
        const vb = typeof s.col === "string" ? b.r[tb.colIndex(s.col)] : call(s.col, tb.record(b.i));
        const c = cmp(va, vb);
        if (c !== 0) return s.desc ? -c : c;
      }
      return a.i - b.i;
    });
    return new MTable(tb.columns, rows.map((x) => x.r));
  },
  "Table.Distinct": (t, cols) => {
    const tb = asTable(t, "Table.Distinct");
    const idx = cols === undefined || cols === null ? tb.columns.map((_, i) => i) : names(cols).map((c) => tb.colIndex(c));
    const seen = new Set<string>();
    return new MTable(tb.columns, tb.rows.filter((r) => {
      const k = JSON.stringify(idx.map((i) => (r[i] instanceof Date ? (r[i] as Date).getTime() : r[i])));
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }));
  },
  "Table.FirstN": (t, n) => {
    const tb = asTable(t, "Table.FirstN");
    if (n instanceof MFunction) {
      const out: MValue[][] = [];
      for (let i = 0; i < tb.rows.length && call(n, tb.record(i)) === true; i++) out.push(tb.rows[i]);
      return new MTable(tb.columns, out);
    }
    return new MTable(tb.columns, tb.rows.slice(0, asNum(n)));
  },
  "Table.LastN": (t, n) => {
    const tb = asTable(t, "Table.LastN");
    return new MTable(tb.columns, tb.rows.slice(Math.max(0, tb.rows.length - asNum(n))));
  },
  "Table.Skip": (t, n) => {
    const tb = asTable(t, "Table.Skip");
    return new MTable(tb.columns, tb.rows.slice(n === undefined ? 1 : asNum(n)));
  },
  "Table.Range": (t, off, count) => {
    const tb = asTable(t, "Table.Range");
    const o = asNum(off);
    return new MTable(tb.columns, tb.rows.slice(o, count === undefined || count === null ? undefined : o + asNum(count)));
  },
  "Table.RemoveFirstN": (t, n) => L["Table.Skip"](t, n),
  "Table.RemoveLastN": (t, n) => {
    const tb = asTable(t, "Table.RemoveLastN");
    return new MTable(tb.columns, tb.rows.slice(0, Math.max(0, tb.rows.length - (n === undefined ? 1 : asNum(n)))));
  },
  "Table.RowCount": (t) => asTable(t, "Table.RowCount").rows.length,
  "Table.ColumnCount": (t) => asTable(t, "Table.ColumnCount").columns.length,
  "Table.ColumnNames": (t) => [...asTable(t, "Table.ColumnNames").columns],
  "Table.Column": (t, c) => {
    const tb = asTable(t, "Table.Column");
    const i = tb.colIndex(asText(c));
    return tb.rows.map((r) => r[i]);
  },
  "Table.ToRecords": (t) => {
    const tb = asTable(t, "Table.ToRecords");
    return tb.rows.map((_, i) => tb.record(i));
  },
  "Table.ToRows": (t) => asTable(t, "Table.ToRows").rows.map((r) => [...r]),
  "Table.FromRecords": (recs) => {
    const list = asList(recs, "Table.FromRecords") as MRecord[];
    const cols: string[] = [];
    list.forEach((r) => r.names.forEach((n) => cols.includes(n) || cols.push(n)));
    return new MTable(cols, list.map((r) => cols.map((c) => r.get(c, true))));
  },
  "Table.FromRows": (rows, cols) => {
    const list = asList(rows, "Table.FromRows").map((r) => asList(r, "Table.FromRows"));
    const width = Math.max(0, ...list.map((r) => r.length));
    const colNames = cols === undefined || cols === null ? Array.from({ length: width }, (_, i) => `Column${i + 1}`) : names(cols);
    return new MTable(colNames, list.map((r) => colNames.map((_, i) => r[i] ?? null)));
  },
  "Table.FromColumns": (lists, cols) => {
    const ls = asList(lists, "Table.FromColumns").map((l) => asList(l, "Table.FromColumns"));
    const n = Math.max(0, ...ls.map((l) => l.length));
    const colNames = cols ? names(cols) : ls.map((_, i) => `Column${i + 1}`);
    return new MTable(colNames, Array.from({ length: n }, (_, r) => ls.map((l) => l[r] ?? null)));
  },
  "Table.FromList": (list, _splitter, cols) => {
    const l = asList(list, "Table.FromList");
    const colNames = cols ? names(cols) : ["Column1"];
    return new MTable(colNames, l.map((v) => [v]));
  },
  "Table.Combine": (ts) => combineTables(asList(ts, "Table.Combine").map((t) => asTable(t, "Table.Combine"))),
  "Table.PromoteHeaders": (t) => {
    const tb = asTable(t, "Table.PromoteHeaders");
    if (!tb.rows.length) return tb;
    return new MTable(tb.rows[0].map((v, i) => (v === null ? `Column${i + 1}` : toText(v))), tb.rows.slice(1));
  },
  "Table.DemoteHeaders": (t) => {
    const tb = asTable(t, "Table.DemoteHeaders");
    return new MTable(tb.columns.map((_, i) => `Column${i + 1}`), [tb.columns, ...tb.rows]);
  },
  "Table.FillDown": (t, cols) => {
    const tb = asTable(t, "Table.FillDown");
    const idx = names(cols).map((c) => tb.colIndex(c));
    const last: MValue[] = tb.columns.map(() => null);
    return new MTable(tb.columns, tb.rows.map((r) => r.map((v, i) => {
      if (!idx.includes(i)) return v;
      if (v === null) return last[i];
      last[i] = v;
      return v;
    })));
  },
  "Table.FillUp": (t, cols) => {
    const tb = asTable(t, "Table.FillUp");
    const rev = new MTable(tb.columns, [...tb.rows].reverse());
    const filled = L["Table.FillDown"](rev, cols) as MTable;
    return new MTable(tb.columns, filled.rows.reverse());
  },
  "Table.AddIndexColumn": (t, name, start, step) => {
    const tb = asTable(t, "Table.AddIndexColumn");
    const s = start === undefined || start === null ? 0 : asNum(start);
    const st = step === undefined || step === null ? 1 : asNum(step);
    return new MTable([...tb.columns, asText(name)], tb.rows.map((r, i) => [...r, s + i * st]));
  },
  "Table.UnpivotOtherColumns": (t, keep, attr, val) => {
    const tb = asTable(t, "Table.UnpivotOtherColumns");
    const k = names(keep);
    const ki = k.map((c) => tb.colIndex(c));
    const others = tb.columns.map((c, i) => [c, i] as const).filter(([c]) => !k.includes(c));
    const rows: MValue[][] = [];
    for (const r of tb.rows) for (const [c, i] of others) if (r[i] !== null) rows.push([...ki.map((j) => r[j]), c, r[i]]);
    return new MTable([...k, asText(attr), asText(val)], rows);
  },
  "Table.Unpivot": (t, cols, attr, val) => {
    const tb = asTable(t, "Table.Unpivot");
    const u = names(cols);
    const keep = tb.columns.filter((c) => !u.includes(c));
    const ki = keep.map((c) => tb.colIndex(c));
    const rows: MValue[][] = [];
    for (const r of tb.rows) for (const c of u) {
      const v = r[tb.colIndex(c)];
      if (v !== null) rows.push([...ki.map((j) => r[j]), c, v]);
    }
    return new MTable([...keep, asText(attr), asText(val)], rows);
  },
  "Table.Pivot": (t, values, attrCol, valCol, aggFn) => {
    const tb = asTable(t, "Table.Pivot");
    const vals = asList(values, "Table.Pivot").map((v) => toText(v));
    const ai = tb.colIndex(asText(attrCol));
    const vi = tb.colIndex(asText(valCol));
    const keep = tb.columns.filter((_, i) => i !== ai && i !== vi);
    const ki = keep.map((c) => tb.colIndex(c));
    const groups = new Map<string, { key: MValue[]; cells: Map<string, MValue[]> }>();
    for (const r of tb.rows) {
      const key = ki.map((i) => r[i]);
      const k = JSON.stringify(key);
      if (!groups.has(k)) groups.set(k, { key, cells: new Map() });
      const g = groups.get(k)!;
      const a = toText(r[ai]);
      g.cells.set(a, [...(g.cells.get(a) ?? []), r[vi]]);
    }
    const rows = [...groups.values()].map((g) => [
      ...g.key,
      ...vals.map((v) => {
        const cell = g.cells.get(v);
        if (!cell) return null;
        if (aggFn instanceof MFunction) return call(aggFn, cell);
        if (cell.length > 1) throw new MError("There are too many elements in the enumeration — pass an aggregation function, e.g. List.Sum, as Table.Pivot's 5th argument.");
        return cell[0];
      }),
    ]);
    return new MTable([...keep, ...vals], rows);
  },
  "Table.NestedJoin": (t1, k1, t2, k2, newCol, kind) => {
    const a = asTable(t1, "Table.NestedJoin");
    const b = asTable(t2, "Table.NestedJoin");
    const ka = names(k1).map((c) => a.colIndex(c));
    const kb = names(k2).map((c) => b.colIndex(c));
    const jk = typeof kind === "number" ? kind : 1;
    const keyOf = (r: MValue[], idx: number[]) => JSON.stringify(idx.map((i) => (r[i] instanceof Date ? (r[i] as Date).getTime() : r[i])));
    const index = new Map<string, MValue[][]>();
    for (const r of b.rows) index.set(keyOf(r, kb), [...(index.get(keyOf(r, kb)) ?? []), r]);
    const rows: MValue[][] = [];
    const matchedB = new Set<string>();
    for (const r of a.rows) {
      const k = keyOf(r, ka);
      const m = index.get(k) ?? [];
      if (m.length) matchedB.add(k);
      const nested = new MTable(b.columns, m);
      if (jk === 0 /* inner */ && !m.length) continue;
      if (jk === 4 /* leftanti */ && m.length) continue;
      if (jk === 5 /* rightanti */) continue;
      rows.push([...r, nested]);
    }
    if (jk === 2 || jk === 3 || jk === 5) {
      for (const [k, m] of index) if (!matchedB.has(k)) rows.push([...a.columns.map(() => null), new MTable(b.columns, m)]);
    }
    return new MTable([...a.columns, asText(newCol)], rows);
  },
  "Table.Join": (t1, k1, t2, k2, kind) => {
    const nested = L["Table.NestedJoin"](t1, k1, t2, k2, "__j", kind ?? 0) as MTable;
    const b = asTable(t2, "Table.Join");
    return L["Table.ExpandTableColumn"](nested, "__j", b.columns, b.columns);
  },
  "Table.ExpandTableColumn": (t, col, cols, newNames) => {
    const tb = asTable(t, "Table.ExpandTableColumn");
    const ci = tb.colIndex(asText(col));
    const pick = names(cols);
    const out = newNames === undefined || newNames === null ? pick : names(newNames);
    const base = tb.columns.filter((_, i) => i !== ci);
    for (const n of out) if (base.includes(n)) throw new MError(`The column '${n}' already exists. Give the expanded columns new names with the 4th argument.`);
    const rows: MValue[][] = [];
    for (const r of tb.rows) {
      const inner = r[ci];
      const baseVals = r.filter((_, i) => i !== ci);
      if (!(inner instanceof MTable) || inner.rows.length === 0) {
        rows.push([...baseVals.slice(0, ci), ...pick.map(() => null), ...baseVals.slice(ci)]);
        continue;
      }
      for (const ir of inner.rows) {
        rows.push([...baseVals.slice(0, ci), ...pick.map((p) => ir[inner.colIndex(p)]), ...baseVals.slice(ci)]);
      }
    }
    return new MTable([...base.slice(0, ci), ...out, ...base.slice(ci)], rows);
  },
  "Table.AggregateTableColumn": (t, col, specs) => {
    const tb = asTable(t, "Table.AggregateTableColumn");
    const ci = tb.colIndex(asText(col));
    const sp = asList(specs, "Table.AggregateTableColumn").map((s) => asList(s, "spec"));
    const base = tb.columns.filter((_, i) => i !== ci);
    return new MTable(
      [...base.slice(0, ci), ...sp.map((s) => asText(s[2])), ...base.slice(ci)],
      tb.rows.map((r) => {
        const inner = r[ci] as MTable;
        const vals = sp.map((s) => call(asFn(s[1], "agg"), inner.rows.map((x) => x[inner.colIndex(asText(s[0]))])));
        const b = r.filter((_, i) => i !== ci);
        return [...b.slice(0, ci), ...vals, ...b.slice(ci)];
      }),
    );
  },
  "Table.SplitColumn": (t, col, splitter, newCols) => {
    const tb = asTable(t, "Table.SplitColumn");
    const ci = tb.colIndex(asText(col));
    const fn = asFn(splitter, "Table.SplitColumn");
    const parts = tb.rows.map((r) => (r[ci] === null ? [] : (asList(call(fn, r[ci]), "splitter result"))));
    let out: string[];
    if (typeof newCols === "number") out = Array.from({ length: newCols }, (_, i) => `${asText(col)}.${i + 1}`);
    else if (newCols === undefined || newCols === null) out = Array.from({ length: Math.max(1, ...parts.map((p) => p.length)) }, (_, i) => `${asText(col)}.${i + 1}`);
    else out = names(newCols);
    const cols = [...tb.columns.slice(0, ci), ...out, ...tb.columns.slice(ci + 1)];
    return new MTable(cols, tb.rows.map((r, i) => [...r.slice(0, ci), ...out.map((_, j) => parts[i][j] ?? null), ...r.slice(ci + 1)]));
  },
  "Table.CombineColumns": (t, cols, combiner, newName) => {
    const tb = asTable(t, "Table.CombineColumns");
    const cs = names(cols);
    const idx = cs.map((c) => tb.colIndex(c));
    const fn = asFn(combiner, "Table.CombineColumns");
    const first = Math.min(...idx);
    const keep = tb.columns.map((c, i) => [c, i] as const).filter(([, i]) => !idx.includes(i));
    const before = keep.filter(([, i]) => i < first);
    const after = keep.filter(([, i]) => i > first);
    return new MTable(
      [...before.map(([c]) => c), asText(newName), ...after.map(([c]) => c)],
      tb.rows.map((r) => [...before.map(([, i]) => r[i]), call(fn, idx.map((i) => r[i])), ...after.map(([, i]) => r[i])]),
    );
  },
  "Table.Buffer": (t) => t,
  "Table.IsEmpty": (t) => asTable(t, "Table.IsEmpty").rows.length === 0,
  "Table.Max": (t, col) => {
    const tb = asTable(t, "Table.Max");
    if (!tb.rows.length) return null;
    const i = tb.colIndex(asText(col));
    let best = 0;
    tb.rows.forEach((r, j) => cmp(r[i], tb.rows[best][i]) > 0 && (best = j));
    return tb.record(best);
  },
  "Table.Min": (t, col) => {
    const tb = asTable(t, "Table.Min");
    if (!tb.rows.length) return null;
    const i = tb.colIndex(asText(col));
    let best = 0;
    tb.rows.forEach((r, j) => cmp(r[i], tb.rows[best][i]) < 0 && (best = j));
    return tb.record(best);
  },
  "Table.TransformRows": (t, f) => {
    const tb = asTable(t, "Table.TransformRows");
    return tb.rows.map((_, i) => call(asFn(f, "Table.TransformRows"), tb.record(i)));
  },
  "Table.Contains": (t, rec) => {
    const tb = asTable(t, "Table.Contains");
    const r = rec as MRecord;
    return tb.rows.some((_, i) => r.names.every((k) => equals(tb.record(i).get(k), r.get(k))));
  },
  "Table.MatchesAnyRows": (t, f) => {
    const tb = asTable(t, "Table.MatchesAnyRows");
    return tb.rows.some((_, i) => call(asFn(f, "Table.MatchesAnyRows"), tb.record(i)) === true);
  },
  "Table.ReplaceErrorValues": (t, specs) => {
    const tb = asTable(t, "Table.ReplaceErrorValues");
    let list = asList(specs, "Table.ReplaceErrorValues");
    if (list.length === 2 && typeof list[0] === "string") list = [list];
    const rows = tb.rows.map((r) => [...r]);
    for (const sp of list) {
      const [col, value] = asList(sp, "Table.ReplaceErrorValues");
      const i = tb.colIndex(asText(col));
      for (const r of rows) if ((r[i] as unknown) instanceof MErrorCell) r[i] = value;
    }
    return new MTable(tb.columns, rows);
  },
  "Table.RemoveRowsWithErrors": (t, cols) => {
    const tb = asTable(t, "Table.RemoveRowsWithErrors");
    const idx = cols === undefined || cols === null ? tb.columns.map((_, i) => i) : asList(cols, "Table.RemoveRowsWithErrors").map((c) => tb.colIndex(asText(c)));
    return new MTable(tb.columns, tb.rows.filter((r) => !idx.some((i) => (r[i] as unknown) instanceof MErrorCell)));
  },
  "Table.SelectRowsWithErrors": (t, cols) => {
    const tb = asTable(t, "Table.SelectRowsWithErrors");
    const idx = cols === undefined || cols === null ? tb.columns.map((_, i) => i) : asList(cols, "Table.SelectRowsWithErrors").map((c) => tb.colIndex(asText(c)));
    return new MTable(tb.columns, tb.rows.filter((r) => idx.some((i) => (r[i] as unknown) instanceof MErrorCell)));
  },

  // ---- List
  "List.Sum": (l) => aggregate("sum", asList(l, "List.Sum")),
  "List.Average": (l) => aggregate("avg", asList(l, "List.Average")),
  "List.Max": (l) => aggregate("max", asList(l, "List.Max")),
  "List.Min": (l) => aggregate("min", asList(l, "List.Min")),
  "List.Median": (l) => aggregate("median", asList(l, "List.Median")),
  "List.Count": (l) => aggregate("count", asList(l, "List.Count")),
  "List.NonNullCount": (l) => aggregate("nonnull", asList(l, "List.NonNullCount")),
  "List.Distinct": (l) => {
    const seen = new Set<string>();
    return asList(l, "List.Distinct").filter((v) => {
      const k = JSON.stringify(v instanceof Date ? v.getTime() : v);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  },
  "List.Sort": (l, order) => {
    const desc = order === 1;
    return [...asList(l, "List.Sort")].sort((a, b) => (desc ? cmp(b, a) : cmp(a, b)));
  },
  "List.Reverse": (l) => [...asList(l, "List.Reverse")].reverse(),
  "List.First": (l, def) => {
    const x = asList(l, "List.First");
    return x.length ? x[0] : (def ?? null);
  },
  "List.Last": (l, def) => {
    const x = asList(l, "List.Last");
    return x.length ? x[x.length - 1] : (def ?? null);
  },
  "List.FirstN": (l, n) => asList(l, "List.FirstN").slice(0, asNum(n)),
  "List.LastN": (l, n) => {
    const x = asList(l, "List.LastN");
    return x.slice(Math.max(0, x.length - asNum(n)));
  },
  "List.Skip": (l, n) => asList(l, "List.Skip").slice(n === undefined ? 1 : asNum(n)),
  "List.Range": (l, o, c) => asList(l, "List.Range").slice(asNum(o), c === undefined ? undefined : asNum(o) + asNum(c)),
  "List.Contains": (l, v) => asList(l, "List.Contains").some((x) => equals(x, v)),
  "List.ContainsAny": (l, vs) => asList(vs, "x").some((v) => asList(l, "List.ContainsAny").some((x) => equals(x, v))),
  "List.ContainsAll": (l, vs) => asList(vs, "x").every((v) => asList(l, "List.ContainsAll").some((x) => equals(x, v))),
  "List.PositionOf": (l, v) => asList(l, "List.PositionOf").findIndex((x) => equals(x, v)),
  "List.Select": (l, f) => asList(l, "List.Select").filter((x) => call(asFn(f, "List.Select"), x) === true),
  "List.Transform": (l, f) => asList(l, "List.Transform").map((x) => call(asFn(f, "List.Transform"), x)),
  "List.TransformMany": (l, f, g) => asList(l, "List.TransformMany").flatMap((x) => asList(call(asFn(f, "x"), x), "x").map((y) => call(asFn(g, "x"), x, y))),
  "List.Accumulate": (l, seed, f) => asList(l, "List.Accumulate").reduce<MValue>((s, x) => call(asFn(f, "List.Accumulate"), s, x), seed),
  "List.Generate": (init, cond, next, sel) => {
    const out: MValue[] = [];
    let v = call(asFn(init, "List.Generate"));
    let guard = 0;
    while (call(asFn(cond, "List.Generate"), v) === true) {
      if (++guard > 10000) throw new MError("List.Generate produced too many items.");
      out.push(sel ? call(asFn(sel, "List.Generate"), v) : v);
      v = call(asFn(next, "List.Generate"), v);
    }
    return out;
  },
  "List.Numbers": (start, count, inc) => Array.from({ length: asNum(count) }, (_, i) => asNum(start) + i * (inc === undefined ? 1 : asNum(inc))),
  "List.Dates": (start, count, step) => {
    const s = toDate(start) as Date;
    const d = step instanceof MDuration ? step.days : 1;
    return Array.from({ length: asNum(count) }, (_, i) => new Date(s.getTime() + i * d * 86400000));
  },
  "List.Combine": (ls) => asList(ls, "List.Combine").flatMap((l) => asList(l, "List.Combine")),
  "List.Zip": (ls) => {
    const lists = asList(ls, "List.Zip").map((l) => asList(l, "List.Zip"));
    const n = Math.max(0, ...lists.map((l) => l.length));
    return Array.from({ length: n }, (_, i) => lists.map((l) => l[i] ?? null));
  },
  "List.RemoveNulls": (l) => asList(l, "List.RemoveNulls").filter((x) => x !== null),
  "List.RemoveItems": (l, items) => asList(l, "List.RemoveItems").filter((x) => !asList(items, "x").some((y) => equals(x, y))),
  "List.IsEmpty": (l) => asList(l, "List.IsEmpty").length === 0,
  "List.AnyTrue": (l) => asList(l, "List.AnyTrue").some((x) => x === true),
  "List.AllTrue": (l) => asList(l, "List.AllTrue").every((x) => x === true),
  "List.MatchesAny": (l, f) => asList(l, "x").some((x) => call(asFn(f, "x"), x) === true),
  "List.MatchesAll": (l, f) => asList(l, "x").every((x) => call(asFn(f, "x"), x) === true),
  "List.Positions": (l) => asList(l, "List.Positions").map((_, i) => i),
  "List.Union": (ls) => L["List.Distinct"](L["List.Combine"](ls)),
  "List.Intersect": (ls) => {
    const lists = asList(ls, "List.Intersect").map((l) => asList(l, "x"));
    return lists[0].filter((x) => lists.every((l) => l.some((y) => equals(x, y))));
  },
  "List.Difference": (a, b) => asList(a, "x").filter((x) => !asList(b, "x").some((y) => equals(x, y))),
  "List.Repeat": (l, n) => Array.from({ length: asNum(n) }, () => asList(l, "x")).flat(),
  "List.Mode": (l) => {
    const counts = new Map<string, [MValue, number]>();
    for (const v of asList(l, "List.Mode")) {
      const k = JSON.stringify(v);
      counts.set(k, [v, (counts.get(k)?.[1] ?? 0) + 1]);
    }
    return [...counts.values()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  },

  // ---- Text
  "Text.Upper": (s) => (s === null ? null : asText(s).toUpperCase()),
  "Text.Lower": (s) => (s === null ? null : asText(s).toLowerCase()),
  "Text.Proper": (s) => (s === null ? null : asText(s).toLowerCase().replace(/(^|[^a-z])([a-z])/g, (_, a, b) => a + b.toUpperCase())),
  "Text.Trim": (s, chars) => {
    if (s === null) return null;
    if (chars !== undefined) {
      const set = typeof chars === "string" ? [chars] : asList(chars, "x").map((x) => asText(x));
      let t = asText(s);
      while (t && set.includes(t[0])) t = t.slice(1);
      while (t && set.includes(t[t.length - 1])) t = t.slice(0, -1);
      return t;
    }
    return asText(s).trim();
  },
  "Text.TrimStart": (s) => (s === null ? null : asText(s).trimStart()),
  "Text.TrimEnd": (s) => (s === null ? null : asText(s).trimEnd()),
  "Text.Clean": (s) => (s === null ? null : asText(s).replace(/[\x00-\x1f\x7f]/g, "")),
  "Text.Length": (s) => (s === null ? null : asText(s).length),
  "Text.Start": (s, n) => (s === null ? null : asText(s).slice(0, asNum(n))),
  "Text.End": (s, n) => (s === null ? null : asText(s).slice(-asNum(n))),
  "Text.Middle": (s, o, n) => (s === null ? null : asText(s).slice(asNum(o), n === undefined ? undefined : asNum(o) + asNum(n))),
  "Text.Range": (s, o, n) => (s === null ? null : asText(s).slice(asNum(o), n === undefined ? undefined : asNum(o) + asNum(n))),
  "Text.Contains": (s, sub, cmpr) => {
    if (s === null) return null;
    const ci = cmpr instanceof MFunction && cmpr.name === "Comparer.OrdinalIgnoreCase";
    return ci ? asText(s).toLowerCase().includes(asText(sub).toLowerCase()) : asText(s).includes(asText(sub));
  },
  "Text.StartsWith": (s, sub, cmpr) => {
    if (s === null) return null;
    const ci = cmpr instanceof MFunction && cmpr.name === "Comparer.OrdinalIgnoreCase";
    return ci ? asText(s).toLowerCase().startsWith(asText(sub).toLowerCase()) : asText(s).startsWith(asText(sub));
  },
  "Text.EndsWith": (s, sub) => (s === null ? null : asText(s).endsWith(asText(sub))),
  "Text.Replace": (s, a, b) => (s === null ? null : asText(s).split(asText(a)).join(asText(b))),
  "Text.Remove": (s, chars) => {
    if (s === null) return null;
    const set = typeof chars === "string" ? [chars] : asList(chars, "x").map((x) => asText(x));
    return [...asText(s)].filter((c) => !set.includes(c)).join("");
  },
  "Text.Select": (s, chars) => {
    if (s === null) return null;
    const set = typeof chars === "string" ? [chars] : asList(chars, "x").map((x) => asText(x));
    return [...asText(s)].filter((c) => set.includes(c)).join("");
  },
  "Text.Split": (s, d) => asText(s).split(asText(d)),
  "Text.Combine": (l, sep) => asList(l, "Text.Combine").filter((x) => x !== null).map((x) => asText(x, "list item")).join(sep === undefined || sep === null ? "" : asText(sep)),
  "Text.PadStart": (s, n, c) => asText(s).padStart(asNum(n), c === undefined ? " " : asText(c)),
  "Text.PadEnd": (s, n, c) => asText(s).padEnd(asNum(n), c === undefined ? " " : asText(c)),
  "Text.From": (v) => (v === null ? null : toText(v)),
  "Text.Reverse": (s) => [...asText(s)].reverse().join(""),
  "Text.Repeat": (s, n) => asText(s).repeat(asNum(n)),
  "Text.PositionOf": (s, sub) => asText(s).indexOf(asText(sub)),
  "Text.Insert": (s, o, t) => asText(s).slice(0, asNum(o)) + asText(t) + asText(s).slice(asNum(o)),
  "Text.BeforeDelimiter": (s, d, idx) => {
    if (s === null) return null;
    const parts = asText(s).split(asText(d));
    const n = idx === undefined ? 0 : asNum(idx);
    return parts.length > n + 1 ? parts.slice(0, n + 1).join(asText(d)) : asText(s);
  },
  "Text.AfterDelimiter": (s, d, idx) => {
    if (s === null) return null;
    const parts = asText(s).split(asText(d));
    const n = idx === undefined ? 0 : asNum(idx);
    return parts.length > n + 1 ? parts.slice(n + 1).join(asText(d)) : "";
  },
  "Text.BetweenDelimiters": (s, a, b) => {
    if (s === null) return null;
    const t = asText(s);
    const i = t.indexOf(asText(a));
    if (i < 0) return "";
    const rest = t.slice(i + asText(a).length);
    const j = rest.indexOf(asText(b));
    return j < 0 ? rest : rest.slice(0, j);
  },
  "Text.Format": (fmt, args) => asText(fmt).replace(/#\{(\w+)\}/g, (_, k) => {
    const v = Array.isArray(args) ? args[Number(k)] : args instanceof MRecord ? args.get(k) : null;
    return toText(v);
  }),
  "Text.ToList": (s) => [...asText(s)],
  "Character.FromNumber": (n) => String.fromCharCode(asNum(n)),

  // ---- Number
  "Number.From": (v) => toNumber(v),
  "Number.FromText": (v) => toNumber(v),
  "Number.ToText": (v, fmt) => {
    if (v === null) return null;
    const n = asNum(v);
    if (typeof fmt === "string") {
      const m = fmt.match(/^([NnFfPp])(\d*)$/);
      if (m) {
        const d = m[2] === "" ? 2 : Number(m[2]);
        if (m[1].toLowerCase() === "p") return (n * 100).toFixed(d) + " %";
        const s = n.toFixed(d);
        return m[1].toLowerCase() === "n" ? s.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : s;
      }
    }
    return toText(n);
  },
  "Number.Round": (v, d) => {
    if (v === null) return null;
    const f = Math.pow(10, d === undefined || d === null ? 0 : asNum(d));
    const x = asNum(v) * f;
    // Power Query rounds half to even by default.
    const r = Math.round(x);
    const isHalf = Math.abs(x - Math.trunc(x)) === 0.5;
    return (isHalf ? (r % 2 === 0 ? r : r - 1) : r) / f;
  },
  "Number.RoundUp": (v, d) => (v === null ? null : Math.ceil(asNum(v) * Math.pow(10, d ? asNum(d) : 0)) / Math.pow(10, d ? asNum(d) : 0)),
  "Number.RoundDown": (v, d) => (v === null ? null : Math.floor(asNum(v) * Math.pow(10, d ? asNum(d) : 0)) / Math.pow(10, d ? asNum(d) : 0)),
  "Number.Abs": (v) => (v === null ? null : Math.abs(asNum(v))),
  "Number.Mod": (a, b) => (a === null ? null : asNum(a) % asNum(b)),
  "Number.IntegerDivide": (a, b) => (a === null ? null : Math.trunc(asNum(a) / asNum(b))),
  "Number.Power": (a, b) => Math.pow(asNum(a), asNum(b)),
  "Number.Sqrt": (a) => Math.sqrt(asNum(a)),
  "Number.Sign": (a) => Math.sign(asNum(a)),
  "Number.IsEven": (a) => asNum(a) % 2 === 0,
  "Number.IsOdd": (a) => Math.abs(asNum(a) % 2) === 1,
  "Number.IsNaN": (a) => typeof a === "number" && isNaN(a),
  "Int64.From": (v) => (v === null ? null : Math.round(toNumber(v) as number)),
  "Decimal.From": (v) => toNumber(v),
  "Currency.From": (v) => toNumber(v),
  "Percentage.From": (v) => toNumber(v),
  "Logical.From": (v) => convertType(v, new MType("logical")),
  "Logical.FromText": (v) => convertType(v, new MType("logical")),

  // ---- Date
  "#table": (cols, rows) => {
    const names = asList(cols, "#table").map((c) => asText(c, "a column name"));
    const data = asList(rows, "#table").map((r) => {
      const vals = asList(r, "#table");
      if (vals.length !== names.length) throw new MError(`Each #table row needs ${names.length} values.`);
      return vals;
    });
    return new MTable(names, data);
  },
  "#date": (y, m, d) => new Date(Date.UTC(asNum(y), asNum(m) - 1, asNum(d))),
  "#datetime": (y, m, d) => new Date(Date.UTC(asNum(y), asNum(m) - 1, asNum(d))),
  "#duration": (d) => new MDuration(asNum(d)),
  "Date.From": (v) => toDate(v),
  "Date.FromText": (v) => toDate(v),
  "DateTime.From": (v) => toDate(v),
  "DateTime.Date": (v) => toDate(v),
  "DateTime.LocalNow": () => new Date(Date.UTC(2024, 11, 31)),
  "Date.Year": (d) => (d === null ? null : (toDate(d) as Date).getUTCFullYear()),
  "Date.Month": (d) => (d === null ? null : (toDate(d) as Date).getUTCMonth() + 1),
  "Date.Day": (d) => (d === null ? null : (toDate(d) as Date).getUTCDate()),
  "Date.QuarterOfYear": (d) => (d === null ? null : Math.floor((toDate(d) as Date).getUTCMonth() / 3) + 1),
  "Date.DayOfWeek": (d, first) => {
    if (d === null) return null;
    const w = (toDate(d) as Date).getUTCDay();
    const f = typeof first === "number" ? first : 0;
    return (w - f + 7) % 7;
  },
  "Date.DayOfYear": (d) => {
    const x = toDate(d) as Date;
    return Math.round((x.getTime() - Date.UTC(x.getUTCFullYear(), 0, 1)) / 86400000) + 1;
  },
  "Date.WeekOfYear": (d) => {
    const x = toDate(d) as Date;
    const jan1 = new Date(Date.UTC(x.getUTCFullYear(), 0, 1));
    return Math.floor((Math.round((x.getTime() - jan1.getTime()) / 86400000) + jan1.getUTCDay()) / 7) + 1;
  },
  "Date.MonthName": (d) => (d === null ? null : MONTHS[(toDate(d) as Date).getUTCMonth()]),
  "Date.DayOfWeekName": (d) => (d === null ? null : DAYS[(toDate(d) as Date).getUTCDay()]),
  "Date.AddDays": (d, n) => (d === null ? null : new Date((toDate(d) as Date).getTime() + asNum(n) * 86400000)),
  "Date.AddMonths": (d, n) => (d === null ? null : addMonths(toDate(d) as Date, asNum(n))),
  "Date.AddYears": (d, n) => (d === null ? null : addMonths(toDate(d) as Date, asNum(n) * 12)),
  "Date.AddQuarters": (d, n) => (d === null ? null : addMonths(toDate(d) as Date, asNum(n) * 3)),
  "Date.StartOfMonth": (d) => {
    const x = toDate(d) as Date;
    return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1));
  },
  "Date.EndOfMonth": (d) => {
    const x = toDate(d) as Date;
    return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0));
  },
  "Date.StartOfYear": (d) => new Date(Date.UTC((toDate(d) as Date).getUTCFullYear(), 0, 1)),
  "Date.EndOfYear": (d) => new Date(Date.UTC((toDate(d) as Date).getUTCFullYear(), 11, 31)),
  "Date.StartOfQuarter": (d) => {
    const x = toDate(d) as Date;
    return new Date(Date.UTC(x.getUTCFullYear(), Math.floor(x.getUTCMonth() / 3) * 3, 1));
  },
  "Date.StartOfWeek": (d) => {
    const x = toDate(d) as Date;
    return new Date(x.getTime() - x.getUTCDay() * 86400000);
  },
  "Date.ToText": (d, fmt) => {
    if (d === null) return null;
    const f = fmt instanceof MRecord ? (fmt.get("Format", true) as string) : (fmt as string | undefined);
    return formatDate(toDate(d) as Date, f ?? "M/d/yyyy");
  },
  "Date.IsInPreviousNDays": () => false,
  "Duration.Days": (d) => (d instanceof MDuration ? d.days : null),
  "Duration.From": (n) => new MDuration(asNum(n)),

  // ---- Record
  "Record.Field": (r, n) => (r as MRecord).get(asText(n)),
  "Record.FieldOrDefault": (r, n, def) => ((r as MRecord).has(asText(n)) ? (r as MRecord).get(asText(n)) : (def ?? null)),
  "Record.FieldNames": (r) => [...(r as MRecord).names],
  "Record.FieldValues": (r) => [...(r as MRecord).values],
  "Record.HasFields": (r, n) => names(n).every((x) => (r as MRecord).has(x)),
  "Record.AddField": (r, n, v) => new MRecord([...(r as MRecord).names, asText(n)], [...(r as MRecord).values, v]),
  "Record.RemoveFields": (r, n) => {
    const rm = names(n);
    const rec = r as MRecord;
    const keep = rec.names.filter((x) => !rm.includes(x));
    return new MRecord(keep, keep.map((k) => rec.get(k)));
  },
  "Record.ToTable": (r) => new MTable(["Name", "Value"], (r as MRecord).names.map((n, i) => [n, (r as MRecord).values[i]])),
  "Record.FromList": (vals, n) => new MRecord(names(n), asList(vals, "Record.FromList")),

  // ---- Value / misc
  "Value.Is": (v, t) => isType(v, (t as MType).name),
  "Value.Type": (v) => new MType(typeName(v).toLowerCase()),
  "Value.Equals": (a, b) => equals(a, b),
  "Value.Compare": (a, b) => Math.sign(cmp(a, b)),
  "Splitter.SplitTextByDelimiter": (d) => new MFunction((a) => (a[0] === null ? [] : asText(a[0]).split(asText(d))), 1),
  "Splitter.SplitTextByEachDelimiter": (ds) => new MFunction((a) => {
    let rest = asText(a[0]);
    const out: string[] = [];
    for (const d of asList(ds, "x")) {
      const i = rest.indexOf(asText(d));
      if (i < 0) break;
      out.push(rest.slice(0, i));
      rest = rest.slice(i + asText(d).length);
    }
    return [...out, rest];
  }, 1),
  "Splitter.SplitTextByPositions": (ps) => new MFunction((a) => {
    const s = asText(a[0]);
    const pos = asList(ps, "x").map((x) => asNum(x));
    return pos.map((p, i) => s.slice(p, pos[i + 1]));
  }, 1),
  "Combiner.CombineTextByDelimiter": (d) => new MFunction((a) => asList(a[0], "x").filter((x) => x !== null).map((x) => toText(x)).join(asText(d)), 1),
};

const CONSTANTS: Record<string, MValue> = {
  "Order.Ascending": 0,
  "Order.Descending": 1,
  "JoinKind.Inner": 0,
  "JoinKind.LeftOuter": 1,
  "JoinKind.RightOuter": 2,
  "JoinKind.FullOuter": 3,
  "JoinKind.LeftAnti": 4,
  "JoinKind.RightAnti": 5,
  "MissingField.Ignore": 1,
  "MissingField.UseNull": 2,
  "Day.Sunday": 0,
  "Day.Monday": 1,
  "Occurrence.First": 0,
  "Occurrence.Last": 1,
  "Occurrence.All": 2,
  "QuoteStyle.None": 0,
  "QuoteStyle.Csv": 1,
  "Int64.Type": new MType("Int64.Type"),
  "Currency.Type": new MType("Currency.Type"),
  "Percentage.Type": new MType("Percentage.Type"),
  "Decimal.Type": new MType("Decimal.Type"),
  "Double.Type": new MType("Double.Type"),
  "Text.Type": new MType("text"),
  "Number.Type": new MType("number"),
  "Date.Type": new MType("date"),
  "Logical.Type": new MType("logical"),
};

const REPLACERS: Record<string, MFunction> = {
  "Replacer.ReplaceText": new MFunction((a) => (a[0] === null ? null : typeof a[0] === "string" ? a[0].split(asText(a[1])).join(asText(a[2])) : a[0]), 3, "Replacer.ReplaceText"),
  "Replacer.ReplaceValue": new MFunction((a) => (equals(a[0], a[1]) ? a[2] : a[0]), 3, "Replacer.ReplaceValue"),
  "Comparer.OrdinalIgnoreCase": new MFunction((a) => Math.sign(cmp(String(a[0]).toLowerCase(), String(a[1]).toLowerCase())), 2, "Comparer.OrdinalIgnoreCase"),
  "Comparer.Ordinal": new MFunction((a) => Math.sign(cmp(a[0], a[1])), 2, "Comparer.Ordinal"),
};

// --------------------------------------------------------------------------
// Sources & entry points
// --------------------------------------------------------------------------

function sourceTable(name: string): MTable {
  const t = TABLES.find((x) => x.name === name)!;
  return new MTable(
    t.columns.map((c) => c.name),
    t.rows.map((r) =>
      t.columns.map((c) => {
        const v = r[c.name];
        if (v === undefined) return null;
        if (c.type === "date" && typeof v === "string") return parseIso(v);
        return v as MValue;
      }),
    ),
  );
}

function globalEnv(): Env {
  const env = new Env(null);
  for (const [k, f] of Object.entries(L)) env.set(k, new MFunction((args) => f(...args), f.length, k));
  for (const [k, v] of Object.entries(CONSTANTS)) env.set(k, v);
  for (const [k, v] of Object.entries(REPLACERS)) env.set(k, v);
  for (const t of TABLES) env.thunks.set(t.name, () => sourceTable(t.name));
  // Excel.CurrentWorkbook(){[Name="Sales"]}[Content]
  env.set(
    "Excel.CurrentWorkbook",
    new MFunction(() => new MTable(["Name", "Content"], TABLES.map((t) => [t.name, sourceTable(t.name)])), 0, "Excel.CurrentWorkbook"),
  );
  return env;
}

export type MOutput =
  | { kind: "table"; columns: string[]; rows: MValue[][] }
  | { kind: "list"; items: MValue[] }
  | { kind: "record"; names: string[]; values: MValue[] }
  | { kind: "value"; value: MValue };

export function runM(code: string): MOutput {
  steps = 0;
  const ast = parseM(code);
  const v = evalNode(ast, globalEnv());
  if (v instanceof MTable) return { kind: "table", columns: v.columns, rows: v.rows };
  if (Array.isArray(v)) return { kind: "list", items: v };
  if (v instanceof MRecord) return { kind: "record", names: v.names, values: v.values };
  return { kind: "value", value: v };
}

/** Names of all library functions used, for "must use X" checks. */
export function mFunctionsUsed(code: string): Set<string> {
  const out = new Set<string>();
  for (const t of lex(code)) if (t.t === "id" && (L[t.v] || t.v.includes("."))) out.add(t.v);
  return out;
}

export const M_LIBRARY = Object.keys(L);
