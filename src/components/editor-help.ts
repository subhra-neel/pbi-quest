/**
 * Editor help like Power BI's IntelliSense:
 * - completion entries carry the function's signature and description;
 * - while the cursor is inside a call's parentheses, a tooltip shows the
 *   signature with the current argument highlighted, plus what it expects.
 */
import { StateEffect, StateField, type EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap, showTooltip, type Tooltip } from "@codemirror/view";
import { completionStatus, type Completion, type CompletionContext, type CompletionResult, type CompletionSource } from "@codemirror/autocomplete";
import type { Lang } from "@/lib/engines/types";
import { docsFor, lookupFn, paramIndex, type FnDoc } from "@/lib/function-docs";

interface Frame {
  name: string;
  args: number;
  kind: "(" | "[" | "{";
  /** Document position of the opening bracket. */
  at: number;
}

const lineComment: Record<Lang, string[]> = { dax: ["//", "--"], m: ["//"], sql: ["--"], python: ["#"], r: ["#"] };

/** The innermost function call around the cursor that we have docs for, and which argument the cursor is on. */
export function callAtCursor(state: EditorState, lang: Lang): { doc: FnDoc; arg: number; at: number } | null {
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
      stack.push({ name: text.slice(k + 1, j + 1), args: 0, kind: "(", at: start + i });
    } else if (ch === "[" || ch === "{") stack.push({ name: "", args: 0, kind: ch, at: start + i });
    else if (ch === ")" || ch === "]" || ch === "}") stack.pop();
    else if (ch === "," && stack.length) stack[stack.length - 1].args++;
    i++;
  }
  for (let f = stack.length - 1; f >= 0; f--) {
    const fr = stack[f];
    if (fr.kind !== "(" || !fr.name) continue;
    const doc = lookupFn(lang, fr.name);
    if (doc) return { doc, arg: fr.args, at: fr.at };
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

// ---------------------------------------------------------------------------
// Signature helper, like Excel's formula tooltip:
// - compact by default: one line with the function and the current argument;
// - the arrow expands it to show what the argument expects and what the
//   function does (the choice is remembered);
// - × (or Esc) closes it for this function call; it comes back for the next one.
// ---------------------------------------------------------------------------

const EXPANDED_KEY = "pbi-quest:sig-expanded";
function loadExpanded(): boolean {
  try {
    return localStorage.getItem(EXPANDED_KEY) === "1";
  } catch {
    return false;
  }
}
function saveExpanded(v: boolean) {
  try {
    localStorage.setItem(EXPANDED_KEY, v ? "1" : "0");
  } catch {
    /* private mode: keep it for this session only */
  }
}

const toggleExpanded = StateEffect.define<boolean>();
/** Close the helper for the call whose "(" is at this position. */
const dismissCall = StateEffect.define<number>();

interface SigState {
  expanded: boolean;
  /** "(" position of the call the learner closed the helper for, or -1. */
  dismissedAt: number;
  tooltip: Tooltip | null;
}

function signatureTooltip(state: EditorState, lang: Lang, s: Omit<SigState, "tooltip">): Tooltip | null {
  if (!state.selection.main.empty) return null;
  // The autocomplete list already shows the signature: don't stack two popups.
  if (completionStatus(state) === "active") return null;
  const hit = callAtCursor(state, lang);
  if (!hit || hit.at === s.dismissedAt) return null;
  const { doc, arg, at } = hit;
  const active = paramIndex(doc, arg);
  const expanded = s.expanded;
  return {
    pos: state.selection.main.head,
    above: true,
    strictSide: false,
    arrow: false,
    create: (view) => {
      const dom = el("div", "pbi-sig" + (expanded ? " pbi-sig-open" : ""));
      dom.setAttribute("role", "tooltip");
      const top = el("div", "pbi-sig-top");
      const toggle = el("button", "pbi-sig-btn pbi-sig-toggle");
      toggle.type = "button";
      toggle.textContent = expanded ? "▾" : "▸";
      toggle.title = expanded ? "Hide details" : "Show details";
      toggle.setAttribute("aria-label", toggle.title);
      toggle.setAttribute("aria-expanded", String(expanded));
      const close = el("button", "pbi-sig-btn pbi-sig-close", "×");
      close.type = "button";
      close.title = "Close (Esc)";
      close.setAttribute("aria-label", "Close function help");
      // Keep the cursor in the editor when a button is pressed.
      for (const b of [toggle, close]) b.addEventListener("mousedown", (e) => e.preventDefault());
      toggle.addEventListener("click", () => {
        saveExpanded(!expanded);
        view.dispatch({ effects: toggleExpanded.of(!expanded) });
      });
      close.addEventListener("click", () => view.dispatch({ effects: dismissCall.of(at) }));
      top.append(toggle, signatureLine(doc, active), close);
      dom.append(top);
      if (expanded) {
        const p = doc.params[active];
        if (p?.doc) {
          const ph = el("div", "pbi-sig-help");
          ph.append(el("strong", undefined, p.name === "..." ? "More values" : p.name), `${p.optional ? " (optional)" : ""}: ${p.doc}`);
          dom.append(ph);
        }
        dom.append(el("div", "pbi-sig-desc", doc.description));
      }
      return { dom };
    },
  };
}

function signatureField(lang: Lang) {
  return StateField.define<SigState>({
    create: (state) => {
      const base = { expanded: loadExpanded(), dismissedAt: -1 };
      return { ...base, tooltip: signatureTooltip(state, lang, base) };
    },
    update(value, tr) {
      let { expanded, dismissedAt } = value;
      let changed = false;
      for (const e of tr.effects) {
        if (e.is(toggleExpanded)) {
          expanded = e.value;
          changed = true;
        }
        if (e.is(dismissCall)) {
          dismissedAt = e.value;
          changed = true;
        }
      }
      if (tr.docChanged && dismissedAt >= 0) dismissedAt = tr.changes.mapPos(dismissedAt);
      // Closing lasts until the cursor leaves that call.
      if (dismissedAt >= 0 && (tr.docChanged || tr.selection)) {
        const hit = callAtCursor(tr.state, lang);
        if (!hit || hit.at !== dismissedAt) dismissedAt = -1;
      }
      if (!changed && !tr.docChanged && !tr.selection && !tr.effects.length) return value;
      return { expanded, dismissedAt, tooltip: signatureTooltip(tr.state, lang, { expanded, dismissedAt }) };
    },
    provide: (f) => showTooltip.from(f, (v) => v.tooltip),
  });
}

/** Esc closes the helper (when no autocomplete list is open, which Esc closes first). */
function escToClose(field: StateField<SigState>, lang: Lang) {
  return keymap.of([
    {
      key: "Escape",
      run: (view) => {
        const v = view.state.field(field, false);
        if (!v?.tooltip) return false;
        const hit = callAtCursor(view.state, lang);
        if (!hit) return false;
        view.dispatch({ effects: dismissCall.of(hit.at) });
        return true;
      },
    },
  ]);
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
    padding: "5px 6px",
    borderRadius: "8px",
    border: "1px solid var(--line-strong)",
    background: "var(--surface)",
    color: "var(--ink)",
    boxShadow: "0 6px 20px rgba(0,0,0,.12)",
    fontFamily: "var(--font-sans, system-ui)",
    fontSize: "12.5px",
    lineHeight: "1.45",
  },
  ".pbi-sig-top": { display: "flex", alignItems: "flex-start", gap: "6px" },
  ".pbi-sig-top .pbi-sig-line": { flex: "1", minWidth: "0" },
  ".pbi-sig-btn": {
    flex: "none",
    width: "20px",
    height: "20px",
    marginTop: "-1px",
    display: "grid",
    placeItems: "center",
    border: "none",
    borderRadius: "4px",
    background: "transparent",
    color: "var(--muted)",
    cursor: "pointer",
    fontSize: "13px",
    lineHeight: "1",
    padding: "0",
  },
  ".pbi-sig-btn:hover": { background: "var(--sunk)", color: "var(--ink)" },
  ".pbi-sig-btn:focus-visible": { outline: "2px solid var(--focus)", outlineOffset: "1px" },
  ".pbi-sig-help, .pbi-sig-desc": { paddingLeft: "26px" },
  ".pbi-sig-line, .pbi-info .pbi-sig-line": { fontFamily: "var(--font-mono, ui-monospace, monospace)", fontSize: "12.5px", overflowWrap: "anywhere" },
  ".pbi-sig-name": { fontWeight: "700" },
  ".pbi-sig-param": { color: "var(--muted)" },
  ".pbi-sig-active": { fontWeight: "700", color: "var(--ink)", textDecoration: "underline", textDecorationThickness: "2px", textUnderlineOffset: "3px", textDecorationColor: "var(--gold)" },
  ".pbi-sig-returns": { color: "var(--muted)" },
  ".pbi-sig.pbi-sig-open": { paddingBottom: "8px" },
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
  const field = signatureField(lang);
  return [field, escToClose(field, lang), helpTheme];
}
