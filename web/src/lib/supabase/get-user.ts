import type { User } from "@supabase/supabase-js";
import { connection } from "next/server";
import { getSupabasePublicConfig } from "./env";
import { createClient } from "./server";

export async function getOptionalUser(): Promise<User | null> {
  if (!getSupabasePublicConfig()) {
    return null;
  }

  try {
    await connection();
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error) return null;
    return data.user ?? null;
  } catch {
    return null;
  }
}
