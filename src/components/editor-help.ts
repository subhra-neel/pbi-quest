/**
 * Editor help like Power BI's IntelliSense:
 * - completion entries carry the function's signature and description;
 * - while the cursor is inside a call's parentheses, a tooltip shows the
 *   signature with the current argument highlighted, plus what it expects.
 */
import { StateField, type EditorState, type Extension } from "@codemirror/state";
import { EditorView, showTooltip, type Tooltip } from "@codemirror/view";
import type { Completion, CompletionContext, CompletionResult, CompletionSource } from "@codemirror/autocomplete";
import type { Lang } from "@/lib/engines/types";
import { docsFor, lookupFn, paramIndex, type FnDoc } from "@/lib/function-docs";

interface Frame {
  name: string;
  args: number;
  kind: "(" | "[" | "{";
}

const lineComment: Record<Lang, string[]> = { dax: ["//", "--"], m: ["//"], sql: ["--"], python: ["#"], r: ["#"] };

/** The innermost function call around the cursor that we have docs for, and which argument the cursor is on. */
export function callAtCursor(state: EditorState, lang: Lang): { doc: FnDoc; arg: number } | null {
  const pos = state.selection.main.head;
  const start = Math.max(0, pos - 4000);
  const text = state.doc.sliceString(start, pos);
  const stack: Frame[] = [];
  const comments = lineComment[lang];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (comments.some((c) => text.startsWith(c, i))) {
      const nl = text.indexOf("\n", i);
      if (nl < 0) return null; // cursor is in a comment
      i = nl + 1;
      continue;
    }
    if (lang === "m" && text.startsWith("/*", i)) {
      const end = text.indexOf("*/", i + 2);
      if (end < 0) return null;
      i = end + 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const end = text.indexOf(ch, i + 1);
      if (end < 0) break; // cursor inside a string: keep the frames found so far
      i = end + 1;
      continue;
    }
    // DAX column references [Sales Amount] aren't brackets to track.
    if (lang === "dax" && ch === "[") {
      const end = text.indexOf("]", i + 1);
      if (end < 0) break;
      i = end + 1;
      continue;
    }
    if (ch === "(") {
      let j = i - 1;
      while (j >= 0 && /\s/.test(text[j])) j--;
      let k = j;
      while (k >= 0 && /[A-Za-z0-9_.#]/.test(text[k])) k--;
      stack.push({ name: text.slice(k + 1, j + 1), args: 0, kind: "(" });
    } else if (ch === "[" || ch === "{") stack.push({ name: "", args: 0, kind: ch });
    else if (ch === ")" || ch === "]" || ch === "}") stack.pop();
    else if (ch === "," && stack.length) stack[stack.length - 1].args++;
    i++;
  }
  for (let f = stack.length - 1; f >= 0; f--) {
    const fr = stack[f];
    if (fr.kind !== "(" || !fr.name) continue;
    const doc = lookupFn(lang, fr.name);
    if (doc) return { doc, arg: fr.args };
  }
  return null;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** "NAME(arg1, **arg2**, …) returns" with the active argument emphasised. */
function signatureLine(doc: FnDoc, active: number): HTMLElement {
  const line = el("div", "pbi-sig-line");
  line.append(el("span", "pbi-sig-name", doc.name), "(");
  doc.params.forEach((p, i) => {
    if (i) line.append(", ");
    line.append(el("span", i === active ? "pbi-sig-active" : "pbi-sig-param", p.label));
  });
  if (doc.params.at(-1)?.repeats && doc.params.at(-1)?.name !== "...") line.append(", …");
  line.append(")");
  if (doc.returns.trim()) line.append(el("span", "pbi-sig-returns", doc.returns));
  return line;
}

function signatureTooltip(state: EditorState, lang: Lang): Tooltip | null {
  if (!state.selection.main.empty) return null;
  const hit = callAtCursor(state, lang);
  if (!hit) return null;
  const { doc, arg } = hit;
  const active = paramIndex(doc, arg);
  return {
    pos: state.selection.main.head,
    above: true,
    strictSide: false,
    arrow: false,
    create: () => {
      const dom = el("div", "pbi-sig");
      dom.setAttribute("role", "tooltip");
      dom.append(signatureLine(doc, active));
      const p = doc.params[active];
      if (p?.doc) {
        const ph = el("div", "pbi-sig-help");
        ph.append(el("strong", undefined, p.name === "..." ? "More values" : p.name), `${p.optional ? " (optional)" : ""}: ${p.doc}`);
        dom.append(ph);
      }
      dom.append(el("div", "pbi-sig-desc", doc.description));
      return { dom };
    },
  };
}

function signatureField(lang: Lang) {
  return StateField.define<Tooltip | null>({
    create: (state) => signatureTooltip(state, lang),
    update(value, tr) {
      if (!tr.docChanged && !tr.selection) return value;
      return signatureTooltip(tr.state, lang);
    },
    provide: (f) => showTooltip.from(f),
  });
}

/** Rich info panel for a completion entry. */
export function docInfo(doc: FnDoc): () => HTMLElement {
  return () => {
    const dom = el("div", "pbi-info");
    const sig = signatureLine(doc, -1);
    dom.append(sig, el("p", "pbi-info-desc", doc.description));
    const withDocs = doc.params.filter((p) => p.doc);
    if (withDocs.length) {
      const dl = el("dl", "pbi-info-params");
      for (const p of withDocs) {
        dl.append(el("dt", undefined, p.name === "..." ? "…" : p.name + (p.optional ? " (optional)" : "")), el("dd", undefined, p.doc));
      }
      dom.append(dl);
    }
    return dom;
  };
}

/** Insert "NAME()" and put the cursor between the parentheses, so the signature help opens. */
function applyCall(name: string) {
  return (view: EditorView, _c: Completion, from: number, to: number) => {
    const insert = `${name}()`;
    view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + name.length + 1 }, userEvent: "input.complete" });
  };
}

/** Completion entries for documented functions (optionally limited to the names an engine supports). */
export function functionCompletions(lang: Lang, only?: Iterable<string>): Completion[] {
  const docs = docsFor(lang);
  const names = only ? [...only] : [...docs.values()].map((d) => (lang === "python" ? d.key : d.name));
  return names.map((name) => {
    const doc = lookupFn(lang, name);
    const label = name;
    return {
      label,
      type: "function",
      detail: doc ? `(${doc.params.map((p) => p.name).join(", ")})` : undefined,
      info: doc ? docInfo(doc) : undefined,
      apply: applyCall(label),
      boost: doc ? 1 : 0,
    } satisfies Completion;
  });
}

/** A completion source over the given entries; `word` is the pattern for the text being typed. */
export function sourceFor(options: Completion[], word: RegExp): CompletionSource {
  return (ctx: CompletionContext): CompletionResult | null => {
    const w = ctx.matchBefore(word);
    if (!w || (w.from === w.to && !ctx.explicit)) return null;
    return { from: w.from, options, validFor: word };
  };
}

const helpTheme = EditorView.baseTheme({
  ".cm-tooltip:has(> .pbi-sig)": { border: "none", background: "transparent" },
  ".pbi-sig": {
    maxWidth: "min(560px, 92vw)",
    padding: "8px 10px",
    borderRadius: "8px",
    border: "1px solid var(--line-strong)",
    background: "var(--surface)",
    color: "var(--ink)",
    boxShadow: "0 6px 20px rgba(0,0,0,.12)",
    fontFamily: "var(--font-sans, system-ui)",
    fontSize: "12.5px",
    lineHeight: "1.45",
  },
  ".pbi-sig-line, .pbi-info .pbi-sig-line": { fontFamily: "var(--font-mono, ui-monospace, monospace)", fontSize: "12.5px", overflowWrap: "anywhere" },
  ".pbi-sig-name": { fontWeight: "700" },
  ".pbi-sig-param": { color: "var(--muted)" },
  ".pbi-sig-active": { fontWeight: "700", color: "var(--ink)", textDecoration: "underline", textDecorationThickness: "2px", textUnderlineOffset: "3px", textDecorationColor: "var(--gold)" },
  ".pbi-sig-returns": { color: "var(--muted)" },
  ".pbi-sig-help": { marginTop: "5px" },
  ".pbi-sig-desc": { marginTop: "3px", color: "var(--muted)" },
  ".cm-completionInfo": { padding: "0 !important", border: "1px solid var(--line-strong) !important", borderRadius: "8px", background: "var(--surface) !important", color: "var(--ink)", maxWidth: "380px" },
  ".pbi-info": { padding: "9px 11px", fontSize: "12.5px", lineHeight: "1.45", fontFamily: "var(--font-sans, system-ui)" },
  ".pbi-info-desc": { margin: "6px 0 0" },
  ".pbi-info-params": { margin: "6px 0 0", display: "grid", gridTemplateColumns: "auto 1fr", gap: "2px 8px" },
  ".pbi-info-params dt": { fontFamily: "var(--font-mono, ui-monospace, monospace)", fontWeight: "600" },
  ".pbi-info-params dd": { margin: "0", color: "var(--muted)" },
  ".cm-tooltip.cm-tooltip-autocomplete": { border: "1px solid var(--line-strong)", borderRadius: "8px", background: "var(--surface)", color: "var(--ink)" },
  ".cm-tooltip-autocomplete ul li[aria-selected]": { background: "var(--sunk) !important", color: "var(--ink) !important" },
  ".cm-completionDetail": { color: "var(--muted)", fontStyle: "normal", marginLeft: "6px" },
});

/** Signature help for a language. */
export function signatureHelp(lang: Lang): Extension {
  return [signatureField(lang), helpTheme];
}
