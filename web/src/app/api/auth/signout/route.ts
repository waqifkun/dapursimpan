import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Signout error:", error);
    return NextResponse.json(
      { error: "Gagal keluar dari akun." },
      { status: 500 },
    );
  }
}
