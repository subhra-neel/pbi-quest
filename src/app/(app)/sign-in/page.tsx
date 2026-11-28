"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { useAuth } from "@/lib/sync";

export default function SignInPage() {
  const sb = getSupabase();
  const { user } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup" | "link">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!sb) {
    return (
      <div className="mx-auto max-w-md py-10">
        <h1 className="mb-2 text-2xl font-bold">Sign-in isn&rsquo;t set up here</h1>
        <p className="text-muted">This deployment isn&rsquo;t connected to Supabase, so progress stays in this browser. Everything else works normally.</p>
      </div>
    );
  }
  if (user) {
    return (
      <div className="mx-auto max-w-md py-10">
        <h1 className="mb-2 text-2xl font-bold">You&rsquo;re signed in</h1>
        <p className="mb-4 text-muted">{user.email} — your progress syncs automatically.</p>
        <Link href="/" className="rounded-xl bg-ink px-5 py-2.5 font-semibold text-surface">
          Continue learning
        </Link>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const redirect = `${window.location.origin}/`;
    try {
      if (mode === "link") {
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        setMsg({ kind: "ok", text: "Check your inbox for a sign-in link." });
      } else if (mode === "signup") {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        if (data.session) router.push("/");
        else setMsg({ kind: "ok", text: "Account created. Confirm your email from the link we sent, then sign in." });
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push("/");
      }
    } catch (err) {
      setMsg({ kind: "err", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col gap-5 py-6">
      <div>
        <h1 className="text-[2rem] font-bold">{mode === "signup" ? "Create an account" : "Sign in"}</h1>
        <p className="text-muted">Sync your XP, streak and lessons between devices. Progress you&rsquo;ve made in this browser is kept and merged.</p>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-lg border border-line bg-canvas px-3 py-2 font-normal" />
        </label>
        {mode !== "link" && (
          <label className="flex flex-col gap-1 text-sm font-medium">
            Password
            <input type="password" required minLength={6} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} className="rounded-lg border border-line bg-canvas px-3 py-2 font-normal" />
          </label>
        )}
        <button type="submit" disabled={busy} className="mt-1 rounded-xl bg-ink px-5 py-3 font-semibold text-surface disabled:opacity-50">
          {busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "link" ? "Email me a link" : "Sign in"}
        </button>
        {msg && (
          <p role={msg.kind === "err" ? "alert" : "status"} className={`text-sm ${msg.kind === "err" ? "text-bad" : "text-good"}`}>
            {msg.text}
          </p>
        )}
      </form>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {mode !== "signin" && (
          <button type="button" onClick={() => setMode("signin")} className="underline underline-offset-2">
            Sign in with a password
          </button>
        )}
        {mode !== "signup" && (
          <button type="button" onClick={() => setMode("signup")} className="underline underline-offset-2">
            Create an account
          </button>
        )}
        {mode !== "link" && (
          <button type="button" onClick={() => setMode("link")} className="underline underline-offset-2">
            Email me a sign-in link
          </button>
        )}
      </div>
    </div>
  );
}
