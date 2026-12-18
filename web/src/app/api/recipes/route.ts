import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildRecipeEmbeddingText,
  generateRecipeEmbedding,
  toPgVectorString,
} from "@/lib/ai/embedding";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeSocialUrl } from "@/lib/url";
import { ExtractedRecipeSchema, RecipeStatusSchema } from "@/types/database";

const SaveRecipePayloadSchema = ExtractedRecipeSchema.extend({
  sourceUrl: z.string().trim().optional().nullable(),
  rawCaption: z.string().trim().optional().nullable(),
  thumbnailUrl: z.string().trim().url().optional().nullable(),
  status: RecipeStatusSchema.default("saved"),
});

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const query = (searchParams.get("q") ?? "").trim().toLowerCase();
    const statusFilter = (searchParams.get("status") ?? "").trim();
    const tagFilter = (searchParams.get("tag") ?? "").trim().toLowerCase();

    let dbQuery = supabase
      .from("recipes")
      .select(
        `
        id,
        title,
        description,
        source_type,
        servings,
        total_time_minutes,
        status,
        thumbnail_url,
        created_at,
        source_posts ( id, canonical_url, platform, thumbnail_url ),
        recipe_ingredients ( name, normalized_name ),
        recipe_tags ( tags ( id, name ) ),
        recipe_notes ( id )
      `,
      )
      .order("created_at", { ascending: false });

    if (
      statusFilter === "saved" ||
      statusFilter === "cooked" ||
      statusFilter === "favorite"
    ) {
      dbQuery = dbQuery.eq("status", statusFilter);
    }

    const { data, error } = await dbQuery;

    if (error) {
      console.error("Failed to fetch recipes:", error);
      return NextResponse.json(
        { error: "Gagal mengambil daftar resep dari database." },
        { status: 500 },
      );
    }

    const terms = query
      .split(/[,;\s]+/)
      .map((term) => term.trim())
      .filter((term) => term.length > 0);

    const items = (data ?? [])
      .map((row) => {
        const ingredients = (
          row.recipe_ingredients as Array<{
            name: string;
            normalized_name: string;
          }> | null
        ) ?? [];

        const tagLinks = (
          row.recipe_tags as unknown as Array<{
            tags: { id: string; name: string } | null;
          }> | null
        ) ?? [];

        const tags = tagLinks
          .map((link) => link.tags?.name)
          .filter((name): name is string => Boolean(name));

        const sourcePost = Array.isArray(row.source_posts)
          ? row.source_posts[0] ?? null
          : (row.source_posts as {
              id: string;
              canonical_url: string;
              platform: string;
              thumbnail_url?: string | null;
            } | null);

        const notes = (row.recipe_notes as Array<{ id: string }> | null) ?? [];

        return {
          id: row.id,
          title: row.title,
          description: row.description,
          source_type: row.source_type,
          servings: row.servings,
          total_time_minutes: row.total_time_minutes,
          status: row.status,
          thumbnail_url: row.thumbnail_url ?? sourcePost?.thumbnail_url ?? null,
          created_at: row.created_at,
          source_post: sourcePost,
          ingredient_count: ingredients.length,
          ingredient_names: ingredients.map((i) => i.normalized_name),
          tags,
          note_count: notes.length,
        };
      })
      .filter((recipe) => {
        if (tagFilter && !recipe.tags.includes(tagFilter)) {
          return false;
        }

        if (terms.length === 0) return true;

        const haystack = [
          recipe.title.toLowerCase(),
          (recipe.description ?? "").toLowerCase(),
          ...recipe.ingredient_names,
          ...recipe.tags,
        ].join(" ");

        return terms.every((term) => haystack.includes(term));
      });

    return NextResponse.json({ recipes: items });
  } catch (error) {
    console.error("GET /api/recipes error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memuat koleksi resep." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Silakan masuk terlebih dahulu untuk menyimpan resep." },
        { status: 401 },
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = SaveRecipePayloadSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Data resep belum lengkap. Pastikan judul, bahan, dan langkah terisi.",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const payload = parsed.data;
    let sourcePostId: string | null = null;

    if (payload.sourceUrl) {
      const normalized = normalizeSocialUrl(payload.sourceUrl);
      if (normalized) {
        const admin = createAdminClient();
        const { data: existingPost } = await admin
          .from("source_posts")
          .select("id, thumbnail_url")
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
              raw_caption: payload.rawCaption ?? null,
              thumbnail_url: payload.thumbnailUrl ?? null,
              extraction_status: "completed",
              ai_raw_output: {
                title: payload.title,
                description: payload.description,
                source_type: payload.source_type,
                servings: payload.servings,
                total_time_minutes: payload.total_time_minutes,
                ingredients: payload.ingredients,
                steps: payload.steps,
                tags: payload.tags,
              },
            })
            .select("id")
            .single();

          if (sourceError) {
            console.error("source_posts insert error:", sourceError);
          } else {
            sourcePostId = insertedPost.id;
          }
        }
      }
    }

    let embeddingVector: string | null = null;
    try {
      const embedText = buildRecipeEmbeddingText(
        payload.title,
        payload.ingredients.map((item) => item.name),
      );
      const vector = await generateRecipeEmbedding(embedText);
      embeddingVector = toPgVectorString(vector);
    } catch (embedError) {
      console.warn("Embedding generation skipped on save:", embedError);
    }

    const { data: recipeRow, error: recipeError } = await supabase
      .from("recipes")
      .insert({
        user_id: user.id,
        source_post_id: sourcePostId,
        title: payload.title.trim(),
        description: payload.description?.trim() || null,
        source_type: payload.source_type,
        servings: payload.servings,
        total_time_minutes: payload.total_time_minutes,
        status: payload.status,
        thumbnail_url: payload.thumbnailUrl ?? null,
        embedding: embeddingVector,
      })
      .select("id")
      .single();

    if (recipeError || !recipeRow) {
      console.error("recipes insert error:", recipeError);
      return NextResponse.json(
        { error: "Gagal menyimpan resep ke Supabase." },
        { status: 500 },
      );
    }

    if (payload.ingredients.length > 0) {
      const ingredientRows = payload.ingredients.map((item, index) => ({
        recipe_id: recipeRow.id,
        name: item.name.trim(),
        amount: item.amount,
        unit: item.unit?.trim() || null,
        notes: item.notes?.trim() || null,
        order_index: index,
      }));

      const { error: ingError } = await supabase
        .from("recipe_ingredients")
        .insert(ingredientRows);

      if (ingError) {
        console.error("recipe_ingredients insert error:", ingError);
      }
    }

    if (payload.steps.length > 0) {
      const stepRows = payload.steps.map((step, index) => ({
        recipe_id: recipeRow.id,
        step_number: index + 1,
        instruction: step.instruction.trim(),
        timer_seconds: step.timer_seconds,
      }));

      const { error: stepError } = await supabase
        .from("recipe_steps")
        .insert(stepRows);

      if (stepError) {
        console.error("recipe_steps insert error:", stepError);
      }
    }

    const cleanTags = Array.from(
      new Set(
        payload.tags
          .map((tag) => tag.toLowerCase().replace(/^#+/, "").trim())
          .filter((tag) => tag.length > 0 && tag.length <= 32),
      ),
    );

    if (cleanTags.length > 0) {
      const { error: tagInsertError } = await supabase
        .from("tags")
        .upsert(
          cleanTags.map((name) => ({ name })),
          { onConflict: "name", ignoreDuplicates: true },
        );

      if (tagInsertError) {
        console.error("tags upsert error:", tagInsertError);
      }

      const { data: tagRows } = await supabase
        .from("tags")
        .select("id, name")
        .in("name", cleanTags);

      if (tagRows && tagRows.length > 0) {
        const { error: linkError } = await supabase.from("recipe_tags").insert(
          tagRows.map((tag) => ({
            recipe_id: recipeRow.id,
            tag_id: tag.id,
          })),
        );

        if (linkError) {
          console.error("recipe_tags insert error:", linkError);
        }
      }
    }

    return NextResponse.json({ id: recipeRow.id }, { status: 201 });
  } catch (error) {
    console.error("POST /api/recipes error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan resep." },
      { status: 500 },
    );
  }
}
