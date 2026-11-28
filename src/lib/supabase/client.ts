"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/env";

let client: SupabaseClient | null | undefined;

/** Browser Supabase client, or null when the deployment isn't connected to Supabase. */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const env = getSupabaseEnv();
  client = env ? createBrowserClient(env.url, env.key) : null;
  return client;
}
