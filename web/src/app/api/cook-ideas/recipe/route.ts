import { NextResponse } from "next/server";
import {
  GeminiCookIdeaError,
  generateFullRecipeFromIdeaWithGemini,
} from "@/lib/ai/cook-ideas";
import { ExpandCookIdeaRequestSchema } from "@/lib/cook-ideas/options";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Silakan masuk terlebih dahulu untuk meracik resep." },
        { status: 401 },
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = ExpandCookIdeaRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Data ide menu belum lengkap. Coba pilih ulang idenya.",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const recipe = await generateFullRecipeFromIdeaWithGemini(parsed.data);

    return NextResponse.json({ recipe });
  } catch (error) {
    if (error instanceof GeminiCookIdeaError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }

    console.error("POST /api/cook-ideas/recipe error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat meracik resep lengkap." },
      { status: 500 },
    );
  }
}
