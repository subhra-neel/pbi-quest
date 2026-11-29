/**
 * DAX lexer and parser. Produces a small AST that the evaluator walks.
 *
 * Supports measure / calculated-column definitions ("Name = expr",
 * "Table[Col] = expr") and DAX queries (DEFINE ... EVALUATE ... ORDER BY).
 */

export class DaxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DaxError";
  }
}

type TokType = "num" | "str" | "ident" | "qtable" | "col" | "op" | "eof";
export interface Token {
  t: TokType;
  v: string;
  pos: number;
}

const OPS = [":=", "==", "<>", "<=", ">=", "&&", "||", "+", "-", "*", "/", "^", "&", "=", "<", ">", "(", ")", ",", "{", "}", ";"];

export function lex(src: string): Token[] {
  const out: Token[] = [];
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
    if (c === "-" && src[i + 1] === "-") {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      i = end < 0 ? src.length : end + 2;
      continue;
    }
    const start = i;
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      while (i < src.length && /[0-9.]/.test(src[i])) i++;
      if (/[eE]/.test(src[i] ?? "") && /[-+0-9]/.test(src[i + 1] ?? "")) {
        i += 2;
        while (i < src.length && /[0-9]/.test(src[i])) i++;
      }
      out.push({ t: "num", v: src.slice(start, i), pos: start });
      continue;
    }
    if (c === '"') {
      let s = "";
      i++;
      for (;;) {
        if (i >= src.length) throw new DaxError("A text value is missing its closing quote (\").");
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
      out.push({ t: "str", v: s, pos: start });
      continue;
    }
    if (c === "'") {
      let s = "";
      i++;
      for (;;) {
        if (i >= src.length) throw new DaxError("A table name is missing its closing quote (').");
        if (src[i] === "'") {
          if (src[i + 1] === "'") {
            s += "'";
            i += 2;
            continue;
          }
          i++;
          break;
        }
        s += src[i++];
      }
      out.push({ t: "qtable", v: s, pos: start });
      continue;
    }
    if (c === "[") {
      const end = src.indexOf("]", i);
      if (end < 0) throw new DaxError("A column or measure name is missing its closing bracket ].");
      out.push({ t: "col", v: src.slice(i + 1, end).replace(/]]/g, "]"), pos: start });
      i = end + 1;
      continue;
    }
    if (/[A-Za-z_À-￿]/.test(c)) {
      while (i < src.length && /[A-Za-z0-9_.À-￿]/.test(src[i])) i++;
      out.push({ t: "ident", v: src.slice(start, i), pos: start });
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (op) {
      out.push({ t: "op", v: op, pos: start });
      i += op.length;
      continue;
    }
    if (c === "%") {
      out.push({ t: "ident", v: "%", pos: start });
      i++;
      continue;
    }
    throw new DaxError(`Unexpected character "${c}".`);
  }
  out.push({ t: "eof", v: "", pos: src.length });
  return out;
}

export type Expr =
  | { k: "num"; v: number }
  | { k: "str"; v: string }
  | { k: "col"; table?: string; col: string }
  | { k: "ident"; name: string }
  | { k: "call"; name: string; args: Expr[] }
  | { k: "bin"; op: string; l: Expr; r: Expr }
  | { k: "un"; op: string; e: Expr }
  | { k: "var"; vars: [string, Expr][]; body: Expr }
  | { k: "tctor"; rows: Expr[][] };

export type Definition =
  | { kind: "measure"; name: string; table?: string; expr: Expr; source: string }
  | { kind: "column"; table: string; name: string; expr: Expr; source: string }
  | { kind: "table"; name: string; expr: Expr; source: string }
  | { kind: "var"; name: string; expr: Expr; source: string };

export interface OrderItem {
  expr: Expr;
  desc: boolean;
}

export interface Query {
  expr: Expr;
  orderBy: OrderItem[];
}

export interface Program {
  definitions: Definition[];
  queries: Query[];
}

const KEYWORDS = new Set(["var", "return", "define", "evaluate", "order", "by", "measure", "column", "table", "in", "not", "asc", "desc", "start", "at"]);

class Parser {
  i = 0;
  inDefine = false;
  constructor(public toks: Token[], public src: string) {}

  peek(o = 0) {
    return this.toks[Math.min(this.i + o, this.toks.length - 1)];
  }
  next() {
    return this.toks[this.i++];
  }
  isOp(v: string, o = 0) {
    const t = this.peek(o);
    return t.t === "op" && t.v === v;
  }
  isKw(v: string, o = 0) {
    const t = this.peek(o);
    return t.t === "ident" && t.v.toLowerCase() === v;
  }
  expectOp(v: string) {
    const t = this.next();
    if (t.t !== "op" || t.v !== v) {
      throw new DaxError(`Expected "${v}" but found ${describe(t)}.`);
    }
  }

  // --- programs -------------------------------------------------------------

  program(): Program {
    const definitions: Definition[] = [];
    const queries: Query[] = [];
    while (this.peek().t !== "eof") {
      if (this.isKw("define")) {
        this.next();
        this.inDefine = true;
        continue;
      }
      if (this.isKw("evaluate")) {
        this.next();
        const expr = this.expr();
        const orderBy: OrderItem[] = [];
        if (this.isKw("order") && this.isKw("by", 1)) {
          this.next();
          this.next();
          for (;;) {
            const e = this.expr();
            let desc = false;
            if (this.isKw("desc")) {
              this.next();
              desc = true;
            } else if (this.isKw("asc")) this.next();
            orderBy.push({ expr: e, desc });
            if (this.isOp(",")) {
              this.next();
              continue;
            }
            break;
          }
        }
        queries.push({ expr, orderBy });
        continue;
      }
      if (this.isOp(";")) {
        this.next();
        continue;
      }
      definitions.push(this.definition());
    }
    return { definitions, queries };
  }

  definition(): Definition {
    const startPos = this.peek().pos;
    let explicit: "measure" | "column" | "table" | "var" | null = null;
    for (const kw of ["measure", "column", "table", "var"] as const) {
      // Outside DEFINE these words can start an ordinary name ("Var %", "Table Count").
      if (this.inDefine && this.isKw(kw) && !this.isOp("(", 1)) {
        this.next();
        explicit = kw;
        break;
      }
    }
    const t = this.peek();
    // Table[Column] = ...   or   'Table'[Name] = ...
    if ((t.t === "ident" || t.t === "qtable") && this.peek(1).t === "col") {
      this.next();
      const col = this.next().v;
      this.defOp();
      const expr = this.expr();
      const source = this.src.slice(startPos, this.peek().pos).trim();
      if (explicit === "measure") return { kind: "measure", name: col, table: t.v, expr, source };
      return { kind: "column", table: t.v, name: col, expr, source };
    }
    if (t.t === "col") {
      this.next();
      this.defOp();
      const expr = this.expr();
      return { kind: "measure", name: t.v, expr, source: this.src.slice(startPos, this.peek().pos).trim() };
    }
    // A bare name: everything up to the first "=" on the same line, so names
    // like "Sell-Through %" or "Opex % of Revenue" work as in Power BI.
    const nameStart = this.peek().pos;
    let j = this.i;
    while (j < this.toks.length && this.toks[j].t !== "eof" && !(this.toks[j].t === "op" && (this.toks[j].v === "=" || this.toks[j].v === ":="))) j++;
    const rawName = this.src.slice(nameStart, this.toks[j]?.pos ?? this.src.length);
    const firstWord = this.peek().t === "ident" || this.peek().t === "num" || this.peek().t === "qtable" ? this.peek().v : "";
    if (!firstWord) {
      throw new DaxError(`Expected a definition like "Total Sales = SUM(Sales[Quantity])", but found ${describe(this.peek())}.`);
    }
    if (this.toks[j]?.t === "eof" || /[\n([\]{}"]/.test(rawName)) {
      const shown = rawName.split("\n")[0].trim() || firstWord;
      throw new DaxError(`"${shown}" needs an equals sign after it, e.g. "${shown} = SUM(Sales[Quantity])".`);
    }
    this.i = j;
    this.defOp();
    const expr = this.expr();
    const source = this.src.slice(startPos, this.peek().pos).trim();
    const name = rawName.trim().replace(/\s+/g, " ");
    if (explicit === "table") return { kind: "table", name, expr, source };
    if (explicit === "var") return { kind: "var", name, expr, source };
    return { kind: "measure", name, expr, source };
  }

  defOp() {
    if (this.isOp("=") || this.isOp(":=")) {
      this.next();
      return;
    }
    throw new DaxError(`Expected "=" but found ${describe(this.peek())}.`);
  }

  // --- expressions ----------------------------------------------------------

  expr(): Expr {
    if (this.isKw("var")) return this.varBlock();
    return this.or();
  }

  varBlock(): Expr {
    const vars: [string, Expr][] = [];
    while (this.isKw("var")) {
      this.next();
      const n = this.next();
      if (n.t !== "ident") throw new DaxError(`A VAR needs a name, found ${describe(n)}.`);
      if (KEYWORDS.has(n.v.toLowerCase())) throw new DaxError(`"${n.v}" is a reserved word and can't be a variable name.`);
      this.expectOp("=");
      vars.push([n.v, this.expr()]);
    }
    if (!this.isKw("return")) {
      throw new DaxError(`Every VAR block must end with RETURN. Found ${describe(this.peek())} instead.`);
    }
    this.next();
    return { k: "var", vars, body: this.expr() };
  }

  or(): Expr {
    let l = this.and();
    while (this.isOp("||")) {
      this.next();
      l = { k: "bin", op: "||", l, r: this.and() };
    }
    return l;
  }
  and(): Expr {
    let l = this.inExpr();
    while (this.isOp("&&")) {
      this.next();
      l = { k: "bin", op: "&&", l, r: this.inExpr() };
    }
    return l;
  }
  inExpr(): Expr {
    let l = this.cmp();
    for (;;) {
      if (this.isKw("in")) {
        this.next();
        l = { k: "bin", op: "in", l, r: this.cmp() };
      } else if (this.isKw("not") && this.isKw("in", 1)) {
        this.next();
        this.next();
        l = { k: "un", op: "not", e: { k: "bin", op: "in", l, r: this.cmp() } };
      } else return l;
    }
  }
  cmp(): Expr {
    let l = this.concat();
    for (;;) {
      const t = this.peek();
      if (t.t === "op" && ["=", "==", "<>", "<", ">", "<=", ">="].includes(t.v)) {
        this.next();
        l = { k: "bin", op: t.v, l, r: this.concat() };
      } else return l;
    }
  }
  concat(): Expr {
    let l = this.add();
    while (this.isOp("&")) {
      this.next();
      l = { k: "bin", op: "&", l, r: this.add() };
    }
    return l;
  }
  add(): Expr {
    let l = this.mul();
    for (;;) {
      if (this.isOp("+") || this.isOp("-")) {
        const op = this.next().v;
        l = { k: "bin", op, l, r: this.mul() };
      } else return l;
    }
  }
  mul(): Expr {
    let l = this.unary();
    for (;;) {
      if (this.isOp("*") || this.isOp("/")) {
        const op = this.next().v;
        l = { k: "bin", op, l, r: this.unary() };
      } else return l;
    }
  }
  unary(): Expr {
    if (this.isOp("-") || this.isOp("+")) {
      const op = this.next().v;
      return { k: "un", op, e: this.unary() };
    }
    if (this.isKw("not") && !this.isOp("(", 1)) {
      this.next();
      return { k: "un", op: "not", e: this.unary() };
    }
    return this.pow();
  }
  pow(): Expr {
    const l = this.primary();
    if (this.isOp("^")) {
      this.next();
      return { k: "bin", op: "^", l, r: this.unary() };
    }
    return l;
  }

  primary(): Expr {
    const t = this.next();
    switch (t.t) {
      case "num":
        return { k: "num", v: Number(t.v) };
      case "str":
        return { k: "str", v: t.v };
      case "col":
        return { k: "col", col: t.v };
      case "qtable":
        if (this.peek().t === "col") return { k: "col", table: t.v, col: this.next().v };
        return { k: "ident", name: t.v };
      case "ident": {
        if (this.peek().t === "col") return { k: "col", table: t.v, col: this.next().v };
        if (this.isOp("(")) {
          this.next();
          const args: Expr[] = [];
          if (!this.isOp(")")) {
            for (;;) {
              // Empty arguments are allowed in DAX, e.g. RANKX(t, e, , DESC).
              if (this.isOp(",") || this.isOp(")")) args.push({ k: "ident", name: "__blank_arg" });
              else args.push(this.expr());
              if (this.isOp(",")) {
                this.next();
                continue;
              }
              break;
            }
          }
          this.expectOp(")");
          return { k: "call", name: t.v.toUpperCase(), args };
        }
        const lower = t.v.toLowerCase();
        if (lower === "true") return { k: "call", name: "TRUE", args: [] };
        if (lower === "false") return { k: "call", name: "FALSE", args: [] };
        if (KEYWORDS.has(lower) && !["table", "column", "asc", "desc"].includes(lower)) {
          throw new DaxError(`Unexpected keyword "${t.v}".`);
        }
        return { k: "ident", name: t.v };
      }
      case "op":
        if (t.v === "(") {
          const e = this.expr();
          if (this.isOp(",")) {
            // A row in a table constructor: (1, "a")
            const items = [e];
            while (this.isOp(",")) {
              this.next();
              items.push(this.expr());
            }
            this.expectOp(")");
            return { k: "tctor", rows: [items] };
          }
          this.expectOp(")");
          return e;
        }
        if (t.v === "{") {
          const rows: Expr[][] = [];
          if (!this.isOp("}")) {
            for (;;) {
              const item = this.expr();
              if (item.k === "tctor" && item.rows.length === 1) rows.push(item.rows[0]);
              else rows.push([item]);
              if (this.isOp(",")) {
                this.next();
                continue;
              }
              break;
            }
          }
          this.expectOp("}");
          return { k: "tctor", rows };
        }
        throw new DaxError(`Unexpected ${describe(t)}.`);
      case "eof":
        throw new DaxError("The expression ended too early. Check for a missing value or closing bracket.");
    }
  }
}

function describe(t: Token): string {
  if (t.t === "eof") return "the end of the code";
  if (t.t === "str") return `the text "${t.v}"`;
  if (t.t === "col") return `[${t.v}]`;
  if (t.t === "qtable") return `'${t.v}'`;
  return `"${t.v}"`;
}

export function parseProgram(src: string): Program {
  const p = new Parser(lex(src), src);
  return p.program();
}

export function parseExpr(src: string): Expr {
  const p = new Parser(lex(src), src);
  const e = p.expr();
  if (p.peek().t !== "eof") throw new DaxError(`Unexpected ${describe(p.peek())} after the expression.`);
  return e;
}

/** Every function name used anywhere in an expression tree (upper case). */
export function functionsUsed(e: Expr, acc = new Set<string>()): Set<string> {
  switch (e.k) {
    case "call":
      acc.add(e.name);
      e.args.forEach((a) => functionsUsed(a, acc));
      break;
    case "bin":
      functionsUsed(e.l, acc);
      functionsUsed(e.r, acc);
      break;
    case "un":
      functionsUsed(e.e, acc);
      break;
    case "var":
      acc.add("VAR");
      e.vars.forEach(([, v]) => functionsUsed(v, acc));
      functionsUsed(e.body, acc);
      break;
    case "tctor":
      e.rows.forEach((r) => r.forEach((x) => functionsUsed(x, acc)));
      break;
  }
  return acc;
}
