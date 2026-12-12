"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { IconBolt, IconBook, IconCards, IconFlame, IconHeart, IconHome, IconModel, IconPractice, IconProject, IconTerminal, IconUser } from "./icons";
import { SearchButton } from "./command-palette";
import { liveStreak, MAX_HEARTS, refillHearts, useHydrated, useProgress } from "@/lib/store";
import { useAuth } from "@/lib/sync";
import { LANGS, LANG_META } from "@/lib/langs";
import { LangMark } from "./lang-mark";

const NAV = [
  { href: "/", label: "Learn", icon: IconHome },
  { href: "/practice", label: "Practice", icon: IconPractice },
  { href: "/revise", label: "Flashcards", icon: IconCards },
  { href: "/projects", label: "Projects", icon: IconProject },
  { href: "/playground", label: "Playground", icon: IconTerminal },
  { href: "/dataset", label: "Dataset", icon: IconModel },
  { href: "/guide/dax", label: "Handbook", icon: IconBook, match: "/guide" },
  { href: "/profile", label: "Profile", icon: IconUser },
];

export function StatsBar({ compact = false }: { compact?: boolean }) {
  const p = useProgress();
  const hydrated = useHydrated();
  const hearts = refillHearts(p).hearts.count;
  const streak = liveStreak(p);
  return (
    <div className={`flex items-center ${compact ? "gap-3" : "gap-5"} text-sm font-semibold tabular-nums`} aria-live="polite">
      <span className="flex items-center gap-1.5" title={`${streak}-day streak`}>
        <IconFlame size={20} className={streak > 0 ? "text-[#f08c00]" : "text-muted opacity-50"} />
        <span>{hydrated ? streak : "–"}</span>
        <span className="sr-only">day streak</span>
      </span>
      <span className="flex items-center gap-1.5" title="Total XP">
        <IconBolt size={19} className="text-gold" />
        <span>{hydrated ? p.xp.toLocaleString() : "–"}</span>
        <span className="sr-only">XP</span>
      </span>
      {p.settings.hearts && (
        <span className="flex items-center gap-1.5" title={`${hearts} of ${MAX_HEARTS} hearts`}>
          <IconHeart size={19} className="text-heart" />
          <span>{hydrated ? hearts : "–"}</span>
          <span className="sr-only">hearts</span>
        </span>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { user, enabled, sync } = useAuth();
  const active = (href: string, match?: string) =>
    href === "/" ? path === "/" || path.startsWith("/learn") : path.startsWith(match ?? href) || (match === "/guide" && (path.startsWith("/errors") || path.startsWith("/playbook")));

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[232px_1fr] md:bg-[linear-gradient(to_right,var(--surface)_232px,transparent_232px)]">
      <aside className="hidden md:flex flex-col border-r border-line bg-surface sticky top-0 h-dvh px-4 py-5">
        <Link href="/" className="flex items-center gap-2.5 px-2 mb-7">
          <Logo />
          <span className="font-display text-[1.35rem] font-bold tracking-tight">PBI Quest</span>
        </Link>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {NAV.map(({ href, label, icon: Icon, match }) => (
            <Link
              key={href}
              href={href}
              aria-current={active(href, match) ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-[0.95rem] font-medium transition-colors ${
                active(href, match) ? "text-ink" : "text-muted hover:bg-sunk hover:text-ink"
              }`}
              style={active(href, match) ? { background: "var(--sunk)", boxShadow: "inset 3px 0 0 var(--ink)" } : undefined}
            >
              <Icon size={20} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="mt-6 px-3 text-xs font-medium text-muted">Courses</div>
        <div className="mt-2 flex flex-col gap-0.5">
          {LANGS.map((l) => (
            <Link
              key={l}
              href={`/learn/${l}`}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-sm ${path.startsWith(`/learn/${l}`) ? "text-ink font-semibold" : "text-muted hover:text-ink"}`}
            >
              <LangMark lang={l} size={22} />
              {LANG_META[l].label}
            </Link>
          ))}
        </div>
        <div className="mt-auto px-3 text-xs text-muted">
          {enabled ? (
            user ? (
              <span>
                Synced as {user.email}
                {sync === "saving" ? " · saving" : sync === "error" ? " · sync paused" : ""}
              </span>
            ) : (
              <Link href="/sign-in" className="underline underline-offset-2 hover:text-ink">
                Sign in to sync progress
              </Link>
            )
          ) : (
            <span>Progress is saved in this browser.</span>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-col pb-20 md:pb-0">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-line bg-canvas/90 px-4 py-3 backdrop-blur md:px-8">
          <Link href="/" className="flex items-center gap-2 md:hidden">
            <Logo />
            <span className="font-display text-lg font-bold">PBI Quest</span>
          </Link>
          <SearchButton />
          <StatsBar compact />
        </header>
        <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-line bg-surface md:hidden" aria-label="Main">
        {NAV.filter((n) => n.href !== "/dataset" && n.href !== "/revise").map(({ href, label, icon: Icon, match }) => (
          <Link
            key={href}
            href={href}
            aria-current={active(href, match) ? "page" : undefined}
            className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active(href, match) ? "text-ink" : "text-muted"}`}
          >
            <Icon size={22} />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** A tiny "matrix visual" glyph: three bars over a grid row. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="8" fill="var(--ink)" />
      <rect x="7" y="15" width="4.5" height="9" rx="1.2" fill="var(--gold)" />
      <rect x="13.75" y="10" width="4.5" height="14" rx="1.2" fill="var(--gold)" opacity=".75" />
      <rect x="20.5" y="6" width="4.5" height="18" rx="1.2" fill="var(--gold)" opacity=".5" />
    </svg>
  );
}
