"use client";
import { useEffect, useRef } from "react";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, placeholder as cmPlaceholder, drawSelection } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, HighlightStyle, indentOnInput, StreamLanguage, syntaxHighlighting, type StreamParser } from "@codemirror/language";
import { autocompletion, closeBrackets, closeBracketsKeymap, completeFromList, type Completion } from "@codemirror/autocomplete";
import { sql, MSSQL } from "@codemirror/lang-sql";
import { python, pythonLanguage } from "@codemirror/lang-python";
import { r as rMode } from "@codemirror/legacy-modes/mode/r";
import { tags as t } from "@lezer/highlight";
import type { Lang } from "@/lib/engines/types";
import { TABLES } from "@/lib/data/model";
import { M_LIBRARY } from "@/lib/engines/m/interpreter";
import { functionCompletions, signatureHelp, sourceFor } from "./editor-help";

const DAX_FUNCTIONS = `SUM AVERAGE MIN MAX COUNT COUNTA COUNTROWS COUNTBLANK DISTINCTCOUNT SUMX AVERAGEX MINX MAXX COUNTX CONCATENATEX RANKX CALCULATE CALCULATETABLE FILTER ALL ALLEXCEPT ALLSELECTED REMOVEFILTERS KEEPFILTERS VALUES DISTINCT RELATED RELATEDTABLE USERELATIONSHIP TREATAS LOOKUPVALUE EARLIER SELECTEDVALUE HASONEVALUE ISFILTERED ISCROSSFILTERED ADDCOLUMNS SELECTCOLUMNS SUMMARIZE SUMMARIZECOLUMNS TOPN CROSSJOIN UNION INTERSECT EXCEPT ROW GENERATESERIES CALENDAR DATESYTD DATESQTD DATESMTD TOTALYTD TOTALQTD TOTALMTD SAMEPERIODLASTYEAR DATEADD PARALLELPERIOD PREVIOUSMONTH PREVIOUSQUARTER PREVIOUSYEAR NEXTMONTH DATESINPERIOD DATESBETWEEN FIRSTDATE LASTDATE STARTOFMONTH ENDOFMONTH STARTOFQUARTER ENDOFQUARTER STARTOFYEAR ENDOFYEAR CLOSINGBALANCEMONTH CLOSINGBALANCEQUARTER CLOSINGBALANCEYEAR OPENINGBALANCEMONTH OPENINGBALANCEQUARTER OPENINGBALANCEYEAR LASTNONBLANK FIRSTNONBLANK LASTNONBLANKVALUE IF IFERROR SWITCH AND OR NOT TRUE FALSE BLANK ISBLANK COALESCE DIVIDE ROUND ROUNDUP ROUNDDOWN INT ABS MOD POWER SQRT VALUE FORMAT LEFT RIGHT MID LEN UPPER LOWER TRIM SUBSTITUTE SEARCH FIND CONTAINSSTRING DATE YEAR MONTH DAY QUARTER WEEKDAY EOMONTH EDATE DATEDIFF TODAY ISINSCOPE CROSSFILTER OFFSET WINDOW INDEX ORDERBY PARTITIONBY RUNNINGSUM MOVINGAVERAGE PREVIOUS NEXT FIRST LAST COLLAPSE COLLAPSEALL ISATLEVEL INFO.VIEW.RELATIONSHIPS`.split(" ");

const DAX_KEYWORDS = new Set(["var", "return", "define", "evaluate", "order", "by", "asc", "desc", "measure", "column", "table", "in", "not"]);

const daxParser: StreamParser<unknown> = {
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match("//") || stream.match("--")) {
      stream.skipToEnd();
      return "comment";
    }
    if (stream.match(/^"(?:[^"]|"")*"?/)) return "string";
    if (stream.match(/^'(?:[^']|'')*'?/)) return "typeName";
    if (stream.match(/^\[[^\]]*\]?/)) return "propertyName";
    if (stream.match(/^\d+(\.\d+)?/)) return "number";
    const w = stream.match(/^[A-Za-z_][\w.]*/) as RegExpMatchArray | null;
    if (w) {
      const word = w[0];
      if (DAX_KEYWORDS.has(word.toLowerCase())) return "keyword";
      if (stream.peek() === "(") return "variableName.function";
      if (stream.peek() === "[") return "typeName";
      return "variableName";
    }
    if (stream.match(/^(&&|\|\||<>|<=|>=|:=|[-+*/^&=<>])/)) return "operator";
    stream.next();
    return null;
  },
};

const M_KEYWORDS = new Set(["let", "in", "each", "if", "then", "else", "try", "otherwise", "error", "and", "or", "not", "as", "is", "type", "null", "true", "false", "meta", "optional", "nullable"]);

const mParser: StreamParser<{ inComment: boolean }> = {
  startState: () => ({ inComment: false }),
  token(stream, state) {
    if (state.inComment) {
      if (stream.skipTo("*/")) {
        stream.match("*/");
        state.inComment = false;
      } else stream.skipToEnd();
      return "comment";
    }
    if (stream.eatSpace()) return null;
    if (stream.match("//")) {
      stream.skipToEnd();
      return "comment";
    }
    if (stream.match("/*")) {
      state.inComment = true;
      return "comment";
    }
    if (stream.match(/^#"(?:[^"]|"")*"?/)) return "variableName";
    if (stream.match(/^"(?:[^"]|"")*"?/)) return "string";
    if (stream.match(/^#[a-z]+/)) return "variableName.function";
    if (stream.match(/^\d+(\.\d+)?/)) return "number";
    if (stream.match(/^\[[^\]=]*\]/)) return "propertyName";
    const w = stream.match(/^[A-Za-z_][\w]*(\.[A-Za-z_]\w*)*/) as RegExpMatchArray | null;
    if (w) {
      if (M_KEYWORDS.has(w[0])) return "keyword";
      if (w[0].includes(".")) return "variableName.function";
      return "variableName";
    }
    if (stream.match(/^(=>|<>|<=|>=|[-+*/&=<>])/)) return "operator";
    stream.next();
    return null;
  },
};

const highlight = HighlightStyle.define([
  { tag: t.keyword, color: "var(--py)", fontWeight: "600" },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: "var(--sql)" },
  { tag: t.string, color: "var(--m)" },
  { tag: t.number, color: "var(--dax-ink)" },
  { tag: t.comment, color: "var(--muted)", fontStyle: "italic" },
  { tag: [t.propertyName], color: "var(--r)" },
  { tag: [t.typeName, t.className], color: "var(--dax-ink)", fontWeight: "600" },
  { tag: t.operator, color: "var(--muted)" },
  { tag: [t.bool, t.null, t.atom], color: "var(--dax-ink)", fontWeight: "600" },
]);

const columnRefs = TABLES.flatMap((tb) => tb.columns.map((c) => (/^[A-Za-z]\w*$/.test(tb.name) && tb.name !== "Date" ? `${tb.name}[${c.name}]` : `'${tb.name}'[${c.name}]`)));

function completions(lang: Lang): Completion[] {
  const tableNames = TABLES.map((tb) => ({ label: tb.name, type: "class" }));
  if (lang === "dax") return [...columnRefs.map((c) => ({ label: c, type: "property" })), ...tableNames];
  if (lang === "m") return [...[...M_KEYWORDS].map((k) => ({ label: k, type: "keyword" })), ...tableNames, ...["Order.Ascending", "Order.Descending", "JoinKind.LeftOuter", "JoinKind.Inner", "JoinKind.LeftAnti", "Int64.Type", "Replacer.ReplaceText", "Replacer.ReplaceValue"].map((c) => ({ label: c, type: "constant" }))];
  const cols = TABLES.flatMap((tb) => tb.columns.map((c) => ({ label: c.name, type: "property", detail: tb.name })));
  return [...tableNames, ...cols];
}

// Patterns for the word being typed: dotted names in DAX/M/R, plain words in SQL and after a dot in Python.
const WORD: Record<Lang, RegExp> = { dax: /[A-Za-z_][\w.]*$/, m: /[A-Za-z_#][\w.]*$/, sql: /[A-Za-z_]\w*$/, python: /[A-Za-z_]\w*$/, r: /[A-Za-z_.][\w.]*$/ };

function languageFor(lang: Lang): Extension[] {
  switch (lang) {
    case "dax":
      return [StreamLanguage.define(daxParser), autocompletion({ override: [sourceFor(functionCompletions("dax", DAX_FUNCTIONS), WORD.dax), completeFromList(completions("dax"))] })];
    case "m":
      return [
        StreamLanguage.define(mParser),
        autocompletion({ override: [sourceFor(functionCompletions("m", M_LIBRARY), WORD.m), completeFromList(completions("m"))] }),
      ];
    case "sql":
      return [
        sql({ dialect: MSSQL, upperCaseKeywords: true, schema: Object.fromEntries(TABLES.map((tb) => [tb.name, tb.columns.map((c) => c.name)])) }),
        MSSQL.language.data.of({ autocomplete: sourceFor(functionCompletions("sql"), WORD.sql) }),
      ];
    case "python":
      return [python(), pythonLanguage.data.of({ autocomplete: sourceFor(functionCompletions("python"), WORD.python) }), autocompletion()];
    case "r":
      return [StreamLanguage.define(rMode), autocompletion({ override: [sourceFor(functionCompletions("r"), WORD.r), completeFromList(completions("r"))] })];
  }
}

export function CodeEditor({
  lang,
  value,
  onChange,
  onRun,
  minHeight = 160,
  ariaLabel = "Code editor",
  readOnly = false,
}: {
  lang: Lang;
  value: string;
  onChange?: (v: string) => void;
  onRun?: () => void;
  minHeight?: number;
  ariaLabel?: string;
  readOnly?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRun);
  useEffect(() => {
    onChangeRef.current = onChange;
    onRunRef.current = onRun;
  });

  useEffect(() => {
    if (!host.current) return;
    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        drawSelection(),
        history(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        syntaxHighlighting(highlight),
        keymap.of([
          { key: "Mod-Enter", run: () => (onRunRef.current?.(), true) },
          { key: "Shift-Enter", run: () => (onRunRef.current?.(), true) },
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          indentWithTab,
        ]),
        ...languageFor(lang),
        readOnly ? [] : signatureHelp(lang),
        EditorView.lineWrapping,
        EditorState.readOnly.of(readOnly),
        EditorView.contentAttributes.of({ "aria-label": ariaLabel }),
        cmPlaceholder(lang === "dax" ? "Measure name = expression" : "Write your code here"),
        EditorView.theme({ "&": { minHeight: `${minHeight}px` }, ".cm-content": { minHeight: `${minHeight}px`, padding: "10px 0" }, ".cm-line": { padding: "0 12px" } }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) onChangeRef.current?.(u.state.doc.toString());
        }),
      ],
    });
    view.current = new EditorView({ state, parent: host.current });
    return () => {
      view.current?.destroy();
      view.current = null;
    };
    // The editor is created once per language; value changes from outside are synced below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, readOnly]);

  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) {
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
    }
  }, [value]);

  return <div ref={host} className="overflow-hidden rounded-[10px] border border-line" />;
}

/** Read-only, highlighted code for concept cards. */
export function CodeBlock({ lang, code }: { lang: Lang; code: string }) {
  return <CodeEditor lang={lang} value={code} readOnly minHeight={0} ariaLabel="Example code" />;
}
