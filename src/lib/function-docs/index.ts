/**
 * Function reference for the editor: signatures, descriptions and argument
 * help, shown in autocomplete and as a signature-help tooltip while typing.
 *
 * Each language file is a compact text block:
 *
 *   NAME(arg1, [arg2], ...) — What the function does.
 *     arg1: What arg1 is.
 *     arg2: What arg2 is.
 *
 * Arguments in [brackets] or starting with "optional" are optional; a trailing
 * "..." means the previous argument can repeat.
 */
import type { Lang } from "@/lib/engines/types";
import { DAX_DOCS } from "./dax";
import { M_DOCS } from "./m";
import { SQL_DOCS } from "./sql";
import { PYTHON_DOCS } from "./python";
import { R_DOCS } from "./r";

export interface FnParam {
  /** Text shown in the signature, e.g. "[filter1]" or "optional columnType as nullable type". */
  label: string;
  name: string;
  optional: boolean;
  repeats: boolean;
  doc?: string;
}

export interface FnDoc {
  name: string;
  /** Lookup key (DAX/SQL upper case, Python the last dotted part). */
  key: string;
  signature: string;
  params: FnParam[];
  /** Text after the closing parenthesis, e.g. " as table". */
  returns: string;
  description: string;
  /** First parameter of a repeating group such as "value1, result1, ..." (cycled for later arguments). */
  repeatFrom?: number;
}

function splitTopLevel(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    if (ch === ")" || ch === "]" || ch === "}") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function parseBlock(block: string, lang: Lang): FnDoc[] {
  const docs: FnDoc[] = [];
  let cur: FnDoc | null = null;
  for (const raw of block.split("\n")) {
    if (!raw.trim()) continue;
    if (/^\s/.test(raw) && cur) {
      const m = raw.trim().match(/^([\w.]+):\s*(.*)$/);
      if (m) {
        const p = cur.params.find((x) => x.name === m[1]);
        if (p) p.doc = m[2];
      }
      continue;
    }
    const sep = raw.indexOf(" — ");
    if (sep < 0) continue;
    const head = raw.slice(0, sep);
    const open = head.indexOf("(");
    if (open < 0) continue;
    let depth = 0;
    let close = -1;
    for (let i = open; i < head.length; i++) {
      if (head[i] === "(") depth++;
      else if (head[i] === ")" && --depth === 0) {
        close = i;
        break;
      }
    }
    if (close < 0) continue;
    const m = [raw, head.slice(0, close + 1), head.slice(close + 1), raw.slice(sep + 3)];
    const sig = m[1];
    const name = sig.slice(0, open);
    const inner = sig.slice(open + 1, -1);
    const parts = splitTopLevel(inner);
    const params: FnParam[] = [];
    for (const part of parts) {
      if (part === "..." || part === "…") {
        if (params.length) {
          params[params.length - 1].repeats = true;
          // "value1, result1, ..." repeats as a pair: group the trailing params whose names end in 1.
          let k = params.length - 1;
          while (k > 0 && /1$/.test(params[k - 1].name) && /1$/.test(params[k].name)) k--;
          for (let g = k; g < params.length; g++) params[g].repeats = true;
        }
        else params.push({ label: "...", name: "...", optional: false, repeats: true });
        continue;
      }
      const optional = part.startsWith("[") || part.startsWith("optional ") || /=/.test(part);
      const bare = part.replace(/^\[|\]$/g, "").replace(/^optional\s+/, "").replace(/^\*+/, "");
      const pname = bare.split(/[\s=]/)[0];
      params.push({ label: part, name: pname, optional, repeats: false });
    }
    const key = lang === "python" ? name.split(".").pop()! : lang === "dax" || lang === "sql" ? name.toUpperCase() : name;
    const lastRep = params.findLastIndex((p) => p.repeats);
    const firstRep = lastRep < 0 ? undefined : params.findIndex((p) => p.repeats);
    cur = { name, key, signature: sig + m[2], params, returns: m[2], description: m[3], repeatFrom: firstRep };
    docs.push(cur);
  }
  return docs;
}

const cache = new Map<Lang, Map<string, FnDoc>>();

export function docsFor(lang: Lang): Map<string, FnDoc> {
  let m = cache.get(lang);
  if (!m) {
    const block = { dax: DAX_DOCS, m: M_DOCS, sql: SQL_DOCS, python: PYTHON_DOCS, r: R_DOCS }[lang];
    m = new Map();
    for (const d of parseBlock(block, lang)) if (!m.has(d.key)) m.set(d.key, d);
    cache.set(lang, m);
  }
  return m;
}

/** Find the doc for a name as typed in code ("calculate", "np.polyfit", "Table.AddColumn"). */
export function lookupFn(lang: Lang, typed: string): FnDoc | undefined {
  const docs = docsFor(lang);
  if (lang === "dax" || lang === "sql") return docs.get(typed.toUpperCase());
  if (lang === "python") return docs.get(typed.split(".").pop()!);
  return docs.get(typed);
}

/** Which parameter the n-th argument (0-based) falls on, accounting for repeating parameters. */
export function paramIndex(doc: FnDoc, argIndex: number): number {
  const last = doc.params.findLastIndex((p) => p.repeats);
  if (last >= 0 && argIndex > last) {
    const from = doc.repeatFrom ?? last;
    return from + ((argIndex - from) % (last - from + 1));
  }
  return argIndex < doc.params.length ? argIndex : -1;
}
