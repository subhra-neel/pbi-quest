"use client";
/**
 * Optional cloud sync. Progress always lives in the browser first; when the
 * learner signs in, it is merged with their saved copy in Supabase and every
 * later change is saved back (debounced).
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";
import { getProgress, mergeProgress, onChange, setProgress, type Progress } from "@/lib/store";

type SyncState = "off" | "idle" | "saving" | "saved" | "error";

interface AuthCtx {
  enabled: boolean;
  user: User | null;
  ready: boolean;
  sync: SyncState;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({ enabled: false, user: null, ready: true, sync: "off", signOut: async () => {} });

export function useAuth() {
  return useContext(Ctx);
}

async function pull(userId: string): Promise<Progress | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.from("pbi_progress").select("data").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return (data?.data as Progress | undefined) ?? null;
}

async function push(userId: string, p: Progress) {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.from("pbi_progress").upsert({ user_id: userId, data: p, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const sb = getSupabase();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!sb);
  const [sync, setSync] = useState<SyncState>(sb ? "idle" : "off");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const merging = useRef(false);

  useEffect(() => {
    if (!sb) return;
    let cancelled = false;
    const handle = async (u: User | null) => {
      if (cancelled) return;
      setUser(u);
      setReady(true);
      if (!u) return;
      merging.current = true;
      try {
        const remote = await pull(u.id);
        const local = getProgress();
        const merged = remote ? mergeProgress(local, remote) : local;
        setProgress(merged, { silent: true });
        await push(u.id, merged);
        setSync("saved");
      } catch {
        setSync("error");
      } finally {
        merging.current = false;
      }
    };
    sb.auth.getUser().then(({ data }) => handle(data.user ?? null));
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") handle(session?.user ?? null);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [sb]);

  useEffect(() => {
    if (!user) return;
    return onChange((p) => {
      if (merging.current) return;
      if (timer.current) clearTimeout(timer.current);
      setSync("saving");
      timer.current = setTimeout(() => {
        push(user.id, p)
          .then(() => setSync("saved"))
          .catch(() => setSync("error"));
      }, 1500);
    });
  }, [user]);

  const value = useMemo<AuthCtx>(
    () => ({
      enabled: !!sb,
      user,
      ready,
      sync,
      signOut: async () => {
        await sb?.auth.signOut();
        setUser(null);
      },
    }),
    [sb, user, ready, sync],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
