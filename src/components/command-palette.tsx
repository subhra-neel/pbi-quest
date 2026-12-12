"use client";
/**
 * Search anything: Ctrl/⌘ + K (or "/") from any page. Lessons, concepts with
 * their analogies, error messages, projects and pages, keyboard-driven.
 */
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { COURSES, PROJECTS } from "@/content";
import { ERROR_GLOSSARY } from "@/content/errors";
import { buildIndex, search, type HitKind, type SearchItem } from "@/lib/search";
import { LangMark } from "./lang-mark";
import { IconBook, IconBulb, IconPlay, IconProject, IconSearch, IconX } from "./icons";

let INDEX: SearchItem[] | null = null;
const getIndex = () => (INDEX ??= buildIndex(COURSES, ERROR_GLOSSARY, PROJECTS));

const KIND_LABEL: Record<HitKind, string> = { page: "Page", lesson: "Lesson", concept: "Concept", error: "Error", project: "Project" };

const noSubscribe = () => () => {};

const SUGGESTED = ["Flashcards", "Daily test", "Fix mistakes", "Playground", "Dataset"];

const Ctx = createContext<{ open: () => void }>({ open: () => {} });
export const usePalette = () => useContext(Ctx);

export function PaletteProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const open = useCallback(() => setOpen(true), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement | null;
      const typing = !!tgt?.closest(".cm-editor") || tgt?.tagName === "TEXTAREA" || tgt?.tagName === "INPUT" || tgt?.tagName === "SELECT" || tgt?.isContentEditable;
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const value = useMemo(() => ({ open }), [open]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {isOpen && <Palette onClose={() => setOpen(false)} />}
    </Ctx.Provider>
  );
}

/** The search button for the top bar. */
export function SearchButton() {
  const { open } = usePalette();
  const mac = useSyncExternalStore(
    noSubscribe,
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );
  return (
    <button
      type="button"
      onClick={open}
      className="flex min-w-0 items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-muted hover:border-line-strong hover:text-ink md:w-[340px]"
      aria-label="Search lessons, concepts and errors"
    >
      <IconSearch size={17} />
      <span className="hidden truncate sm:inline">Search lessons, concepts, errors</span>
      <kbd className="ml-auto hidden whitespace-nowrap rounded border border-line px-1.5 text-[11px] font-medium md:inline">{mac ? "⌘K" : "Ctrl K"}</kbd>
    </button>
  );
}

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const hits = useMemo(() => {
    const index = getIndex();
    if (!q.trim()) return SUGGESTED.map((t) => index.find((i) => i.kind === "page" && i.title === t)).filter((x): x is SearchItem => !!x);
    return search(index, q, 40);
  }, [q]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const go = (item: SearchItem | undefined) => {
    if (!item) return;
    onClose();
    router.push(item.href);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-3 pt-[10vh]" role="dialog" aria-modal="true" aria-label="Search">
      <div className="absolute inset-0 bg-ink/35" onClick={onClose} />
      <div className="rise relative flex max-h-[75vh] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl border border-line bg-surface" style={{ boxShadow: "0 24px 60px -20px rgba(0,0,0,.45)" }}>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <IconSearch size={20} className="shrink-0 text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(hits.length - 1, a + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                go(hits[active]);
              } else if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Try CALCULATE, merge queries, read_excel, circular dependency…"
            className="min-w-0 flex-1 bg-transparent py-4 text-[16px] outline-none placeholder:text-muted"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={hits[active] ? `${listId}-${active}` : undefined}
            aria-autocomplete="list"
            spellCheck={false}
            autoComplete="off"
          />
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-sunk hover:text-ink" aria-label="Close search">
            <IconX size={18} />
          </button>
        </div>
        {!q.trim() && <div className="px-4 pt-3 text-xs font-semibold text-muted">Jump to</div>}
        <ul ref={listRef} id={listId} role="listbox" className="flex-1 overflow-y-auto p-2">
          {hits.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-muted">No matches. Try a function name, an error message or a topic.</li>
          ) : (
            hits.map((h, i) => (
              <li
                key={h.href}
                id={`${listId}-${i}`}
                data-i={i}
                role="option"
                aria-selected={i === active}
                onMouseMove={() => setActive(i)}
                onClick={() => go(h)}
                className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 ${i === active ? "bg-sunk" : ""}`}
              >
                <KindIcon item={h} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{h.title}</div>
                  <div className="truncate text-[12.5px] text-muted">{h.sub}</div>
                </div>
                <span className="shrink-0 rounded-md border border-line px-1.5 py-0.5 text-[11px] font-medium text-muted">{KIND_LABEL[h.kind]}</span>
              </li>
            ))
          )}
        </ul>
        <div className="flex gap-4 border-t border-line px-4 py-2 text-[11.5px] text-muted">
          <span>
            <kbd className="font-sans">↑↓</kbd> move
          </span>
          <span>
            <kbd className="font-sans">Enter</kbd> open
          </span>
          <span>
            <kbd className="font-sans">Esc</kbd> close
          </span>
        </div>
      </div>
    </div>
  );
}

function KindIcon({ item }: { item: SearchItem }) {
  if (item.lang) return <LangMark lang={item.lang} size={26} />;
  const cls = "grid h-[26px] w-[26px] shrink-0 place-items-center rounded-md bg-sunk text-muted";
  const Icon = item.kind === "project" ? IconProject : item.kind === "concept" ? IconBulb : item.kind === "lesson" ? IconPlay : IconBook;
  return (
    <span className={cls}>
      <Icon size={15} />
    </span>
  );
}
