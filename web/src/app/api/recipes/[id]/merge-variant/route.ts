import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeSocialUrl } from "@/lib/url";

const MergeVariantPayloadSchema = z.object({
  note: z.string().trim().min(1).max(1200),
  sourceUrl: z.string().trim().optional().nullable(),
  rawCaption: z.string().trim().optional().nullable(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Silakan masuk terlebih dahulu." },
        { status: 401 },
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = MergeVariantPayloadSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Catatan varian wajib diisi." },
        { status: 400 },
      );
    }

    const { data: targetRecipe } = await supabase
      .from("recipes")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!targetRecipe) {
      return NextResponse.json(
        { error: "Resep tujuan tidak ditemukan di koleksimu." },
        { status: 404 },
      );
    }

    let sourcePostId: string | null = null;
    if (parsed.data.sourceUrl) {
      const normalized = normalizeSocialUrl(parsed.data.sourceUrl);
      if (normalized) {
        const admin = createAdminClient();
        const { data: existingPost } = await admin
          .from("source_posts")
          .select("id")
          .eq("canonical_url", normalized.normalizedUrl)
          .maybeSingle();

        if (existingPost?.id) {
          sourcePostId = existingPost.id;
        } else {
          const { data: insertedPost, error: sourceError } = await admin
            .from("source_posts")
            .insert({
              canonical_url: normalized.normalizedUrl,
              original_url: normalized.rawUrl,
              platform: normalized.platform,
              raw_caption: parsed.data.rawCaption ?? null,
              extraction_status: "completed",
            })
            .select("id")
            .single();

          if (sourceError) {
            console.error("source_posts insert error during merge:", sourceError);
          } else {
            sourcePostId = insertedPost.id;
          }
        }
      }
    }

    const { data: insertedNote, error: noteError } = await supabase
      .from("recipe_notes")
      .insert({
        recipe_id: id,
        source_post_id: sourcePostId,
        note: parsed.data.note,
      })
      .select("id, note, created_at")
      .single();

    if (noteError || !insertedNote) {
      console.error("Merge variant insert error:", noteError);
      return NextResponse.json(
        { error: "Gagal menggabungkan varian ke resep lama." },
        { status: 500 },
      );
    }

    return NextResponse.json(
      { ok: true, recipeId: id, note: insertedNote },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/recipes/[id]/merge-variant error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menggabungkan varian." },
      { status: 500 },
    );
  }
}
