"use client";
import Link from "next/link";
import { useState } from "react";
import { COURSES } from "@/content";
import { LangMark } from "@/components/lang-mark";
import { IconTrophy } from "@/components/icons";
import { ACHIEVEMENTS, emptyProgress, liveStreak, setProgress, today, update, useHydrated, useProgress } from "@/lib/store";
import { useAuth } from "@/lib/sync";
import { LANG_META } from "@/lib/langs";
import { courseProgress } from "@/components/path-view";

export default function ProfilePage() {
  const p = useProgress();
  const hydrated = useHydrated();
  const { enabled, user, signOut, sync } = useAuth();
  const [confirmReset, setConfirmReset] = useState(false);
  const set = <K extends keyof typeof p.settings>(k: K, v: (typeof p.settings)[K]) => update((x) => ({ ...x, settings: { ...x.settings, [k]: v } }));
  if (!hydrated) return null;

  const weeks = 16;
  const days = Array.from({ length: weeks * 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (weeks * 7 - 1 - i));
    const key = today(d);
    return { key, xp: p.activity[key] ?? 0 };
  });
  const max = Math.max(30, ...days.map((d) => d.xp));

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-[2rem] font-bold">{p.settings.name || "Your profile"}</h1>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Total XP", p.xp.toLocaleString()],
          ["Day streak", String(liveStreak(p))],
          ["Lessons done", String(Object.keys(p.lessons).length)],
          ["Code solved", String(p.codeSolved)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-line bg-surface p-4">
            <div className="font-display text-3xl font-bold tabular-nums">{value}</div>
            <div className="text-sm text-muted">{label}</div>
          </div>
        ))}
      </section>

      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="mb-3 text-lg font-bold">Last {weeks} weeks</h2>
        <div className="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto" style={{ gridAutoColumns: "14px" }} role="img" aria-label="Activity heatmap">
          {days.map((d) => (
            <span key={d.key} title={`${d.key}: ${d.xp} XP`} className="h-3.5 w-3.5 rounded-[3px]" style={{ background: d.xp ? `color-mix(in srgb, #f08c00 ${25 + (d.xp / max) * 75}%, var(--line))` : "var(--line)" }} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">Courses</h2>
        <div className="flex flex-col gap-2">
          {COURSES.map((c) => {
            const cp = courseProgress(c, p);
            return (
              <Link key={c.lang} href={`/learn/${c.lang}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 hover:border-line-strong">
                <LangMark lang={c.lang} size={28} />
                <span className="w-36 font-medium">{c.name}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full" style={{ width: `${(cp.done / cp.total) * 100}%`, background: LANG_META[c.lang].color }} />
                </div>
                <span className="w-14 text-right text-sm tabular-nums text-muted">
                  {cp.done}/{cp.total}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">Achievements</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {ACHIEVEMENTS.map((a) => {
            const got = p.achievements[a.id];
            return (
              <div key={a.id} className={`flex items-center gap-3 rounded-xl border p-3 ${got ? "border-gold bg-gold-soft" : "border-line bg-surface opacity-60"}`}>
                <IconTrophy size={24} className={got ? "text-gold-ink" : "text-muted"} />
                <div>
                  <div className="font-semibold">{a.title}</div>
                  <div className="text-sm text-muted">{got ? `Earned ${new Date(got).toLocaleDateString()}` : a.detail}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
        <h2 className="text-lg font-bold">Settings</h2>
        <label className="flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:gap-3">
          <span className="w-40 font-medium">Your name</span>
          <input value={p.settings.name} onChange={(e) => set("name", e.target.value)} placeholder="Shown in the greeting" className="flex-1 rounded-lg border border-line bg-canvas px-3 py-2" />
        </label>
        <div className="flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:gap-3">
          <span className="w-40 font-medium">Daily goal</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Daily goal">
            {[15, 30, 50, 80].map((g) => (
              <button key={g} type="button" role="radio" aria-checked={p.settings.dailyGoal === g} onClick={() => set("dailyGoal", g)} className={`rounded-lg border-2 px-3 py-1.5 ${p.settings.dailyGoal === g ? "border-ink" : "border-line text-muted"}`}>
                {g} XP
              </button>
            ))}
          </div>
        </div>
        <Toggle label="Hearts" detail="Lose a heart for each mistake in a lesson. Turn off to learn without limits." checked={p.settings.hearts} onChange={(v) => set("hearts", v)} />
        <Toggle label="Unlock all lessons" detail="Jump to any lesson, for topics you already know." checked={p.settings.unlockAll} onChange={(v) => set("unlockAll", v)} />
      </section>

      <section className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-5">
        <h2 className="text-lg font-bold">Lesson self-test</h2>
        <p className="text-sm text-muted">Check that every hands-on exercise works in this browser. Any problems are reported automatically.</p>
        <Link href="/selftest" className="self-start rounded-lg border-2 border-line px-3 py-1.5 text-sm font-semibold hover:border-line-strong">
          Open the self-test
        </Link>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <h2 className="text-lg font-bold">Account &amp; data</h2>
        {enabled ? (
          user ? (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span>
                Signed in as <strong>{user.email}</strong>. Progress {sync === "error" ? "couldn't sync — it will retry on your next change" : "is synced across your devices"}.
              </span>
              <button type="button" onClick={signOut} className="rounded-lg border-2 border-line px-3 py-1.5 font-semibold">
                Sign out
              </button>
            </div>
          ) : (
            <p className="text-sm">
              <Link href="/sign-in" className="font-semibold underline">
                Sign in
              </Link>{" "}
              to keep your progress in sync between your laptop and phone.
            </p>
          )
        ) : (
          <p className="text-sm text-muted">Progress is saved in this browser. Cloud sync turns on when this deployment is connected to Supabase.</p>
        )}
        <div className="flex flex-wrap gap-2 text-sm">
          <button
            type="button"
            className="rounded-lg border-2 border-line px-3 py-1.5 font-semibold"
            onClick={() => {
              const blob = new Blob([JSON.stringify(p, null, 2)], { type: "application/json" });
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = `pbi-quest-progress-${today()}.json`;
              a.click();
            }}
          >
            Download my progress
          </button>
          {confirmReset ? (
            <span className="flex items-center gap-2">
              <span className="text-bad">This deletes all progress on this device{user ? " and in your account" : ""}.</span>
              <button type="button" onClick={() => (setProgress({ ...emptyProgress(), updatedAt: Date.now() }), setConfirmReset(false))} className="rounded-lg bg-bad px-3 py-1.5 font-semibold text-on-accent">
                Delete progress
              </button>
              <button type="button" onClick={() => setConfirmReset(false)} className="rounded-lg px-3 py-1.5">
                Cancel
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmReset(true)} className="rounded-lg px-3 py-1.5 font-semibold text-bad hover:bg-bad-soft">
              Reset progress…
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

function Toggle({ label, detail, checked, onChange }: { label: string; detail: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm">
      <span className="w-40 shrink-0 font-medium">{label}</span>
      <span className="flex-1 text-muted">{detail}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className={`relative h-6 w-11 shrink-0 rounded-full transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-focus ${checked ? "bg-good" : "bg-line-strong"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`} />
      </span>
    </label>
  );
}
