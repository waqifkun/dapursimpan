import { connection, NextResponse } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/env";

export async function GET() {
  await connection();
  return NextResponse.json({
    ok: true,
    supabaseConfigured: getSupabasePublicConfig() !== null,
    supabaseAdminConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
    geminiConfigured: Boolean(
      (process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY)?.trim(),
    ),
    workerConfigured: Boolean(process.env.WORKER_URL?.trim()),
  });
}
