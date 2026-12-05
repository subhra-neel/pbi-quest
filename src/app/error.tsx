"use client";
import Link from "next/link";
import { useEffect } from "react";
import { reportIssue } from "@/lib/report";

/** Shown when a page crashes: your progress is safe, try again, and the crash is reported. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    const where = typeof location === "undefined" ? "unknown" : location.pathname;
    reportIssue(where, "app-crash", `${error.name}: ${error.message}${error.digest ? ` (digest ${error.digest})` : ""}\n${(error.stack ?? "").split("\n").slice(0, 6).join("\n")}`);
  }, [error]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-2xl font-bold">Something went wrong on this page</h1>
      <p className="text-muted">Your progress is saved. The problem has been reported so it can be fixed. Try again, or go back to your lessons.</p>
      <div className="flex gap-2">
        <button type="button" onClick={reset} className="rounded-xl bg-ink px-5 py-2.5 font-semibold text-surface">
          Try again
        </button>
        <Link href="/" className="rounded-xl border border-line-strong px-5 py-2.5 font-semibold">
          Back to learning
        </Link>
      </div>
    </main>
  );
}
