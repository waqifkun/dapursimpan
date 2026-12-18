import { NextResponse } from "next/server";
import { z } from "zod";
import { summarizeRecipeDiff } from "@/lib/ai/diff-recipe";
import {
  buildRecipeEmbeddingText,
  DEFAULT_SIMILARITY_THRESHOLD,
  generateRecipeEmbedding,
  generateRecipeEmbeddingsBatch,
  toPgVectorString,
} from "@/lib/ai/embedding";
import { createClient } from "@/lib/supabase/server";
import { normalizeSocialUrl } from "@/lib/url";
import type { RecipeStatus, SourceType } from "@/types/database";

const CheckDuplicatePayloadSchema = z.object({
  title: z.string().trim().default(""),
  ingredients: z.array(z.string().trim()).default([]),
  steps: z.array(z.string().trim()).default([]),
  sourceUrl: z.string().trim().optional().nullable(),
});

export interface DuplicateMatchCard {
  id: string;
  title: string;
  status: RecipeStatus;
  source_type: SourceType;
  servings: number;
  total_time_minutes: number | null;
  created_at: string;
  similarity: number;
  matchType: "exact_url" | "semantic";
  diffSummary: string;
  ingredient_names: string[];
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = CheckDuplicatePayloadSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Data pengecekan duplikat tidak valid." },
        { status: 400 },
      );
    }

    const { title, ingredients, steps, sourceUrl } = parsed.data;
    const cleanIngredients = ingredients.filter((item) => item.length > 0);

    // Lapis 1: Exact URL match (instan, tanpa memanggil API embedding)
    if (sourceUrl) {
      const normalized = normalizeSocialUrl(sourceUrl);
      if (normalized) {
        const { data: sourceRow } = await supabase
          .from("source_posts")
          .select("id")
          .eq("canonical_url", normalized.normalizedUrl)
          .maybeSingle();

        if (sourceRow?.id) {
          const { data: exactRecipe } = await supabase
            .from("recipes")
            .select(
              `
              id,
              title,
              status,
              source_type,
              servings,
              total_time_minutes,
              created_at,
              recipe_ingredients ( name )
            `,
            )
            .eq("source_post_id", sourceRow.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          let matchedRecipe = exactRecipe;

          if (!matchedRecipe) {
            const { data: noteMatch } = await supabase
              .from("recipe_notes")
              .select("recipe_id")
              .eq("source_post_id", sourceRow.id)
              .limit(1)
              .maybeSingle();

            if (noteMatch?.recipe_id) {
              const { data: parentRecipe } = await supabase
                .from("recipes")
                .select(
                  `
                  id,
                  title,
                  status,
                  source_type,
                  servings,
                  total_time_minutes,
                  created_at,
                  recipe_ingredients ( name )
                `,
                )
                .eq("id", noteMatch.recipe_id)
                .maybeSingle();

              matchedRecipe = parentRecipe;
            }
          }

          if (matchedRecipe) {
            const existingIngredients = (
              (matchedRecipe.recipe_ingredients as Array<{ name: string }> | null) ??
              []
            ).map((item) => item.name);

            const topMatch: DuplicateMatchCard = {
              id: matchedRecipe.id,
              title: matchedRecipe.title,
              status: matchedRecipe.status as RecipeStatus,
              source_type: matchedRecipe.source_type as SourceType,
              servings: matchedRecipe.servings,
              total_time_minutes: matchedRecipe.total_time_minutes,
              created_at: matchedRecipe.created_at,
              similarity: 1,
              matchType: "exact_url",
              diffSummary:
                "Tautan postingan yang sama persis sudah pernah kamu simpan di resep ini.",
              ingredient_names: existingIngredients,
            };

            return NextResponse.json({
              hasDuplicate: true,
              topMatch,
              otherMatches: [],
            });
          }
        }
      }
    }

    if (!title && cleanIngredients.length === 0) {
      return NextResponse.json({
        hasDuplicate: false,
        topMatch: null,
        otherMatches: [],
      });
    }

    // Auto-backfill resep lama milik user yang belum punya embedding (misal dari Tahap 2)
    const { data: unembeddedRecipes } = await supabase
      .from("recipes")
      .select("id, title, recipe_ingredients ( name )")
      .is("embedding", null)
      .limit(20);

    if (unembeddedRecipes && unembeddedRecipes.length > 0) {
      try {
        const textsToEmbed = unembeddedRecipes.map((row) =>
          buildRecipeEmbeddingText(
            row.title,
            ((row.recipe_ingredients as Array<{ name: string }> | null) ?? []).map(
              (item) => item.name,
            ),
          ),
        );

        const vectors = await generateRecipeEmbeddingsBatch(textsToEmbed);
        await Promise.all(
          unembeddedRecipes.map((row, index) => {
            const vector = vectors[index];
            if (!vector) return Promise.resolve();
            return supabase
              .from("recipes")
              .update({ embedding: toPgVectorString(vector) })
              .eq("id", row.id);
          }),
        );
      } catch (backfillError) {
        console.warn("Embedding backfill skipped:", backfillError);
      }
    }

    // Lapis 2: Semantic Vector Similarity via pgvector RPC
    const queryText = buildRecipeEmbeddingText(title, cleanIngredients);
    const queryEmbedding = await generateRecipeEmbedding(queryText);

    const { data: similarRows, error: rpcError } = await supabase.rpc(
      "match_similar_recipes",
      {
        query_embedding: toPgVectorString(queryEmbedding),
        match_threshold: DEFAULT_SIMILARITY_THRESHOLD,
        match_count: 3,
      },
    );

    if (rpcError) {
      console.error("match_similar_recipes RPC error:", rpcError);
      return NextResponse.json({
        hasDuplicate: false,
        topMatch: null,
        otherMatches: [],
      });
    }

    const candidates = (similarRows ?? []) as Array<{
      id: string;
      title: string;
      status: RecipeStatus;
      source_type: SourceType;
      thumbnail_url: string | null;
      created_at: string;
      similarity: number;
    }>;

    if (candidates.length === 0) {
      return NextResponse.json({
        hasDuplicate: false,
        topMatch: null,
        otherMatches: [],
      });
    }

    const best = candidates[0];
    const { data: bestDetails } = await supabase
      .from("recipes")
      .select(
        `
        servings,
        total_time_minutes,
        recipe_ingredients ( name, order_index ),
        recipe_steps ( instruction, step_number )
      `,
      )
      .eq("id", best.id)
      .maybeSingle();

    const existingIngredients = (
      (bestDetails?.recipe_ingredients as Array<{
        name: string;
        order_index: number;
      }> | null) ?? []
    )
      .sort((a, b) => a.order_index - b.order_index)
      .map((item) => item.name);

    const existingSteps = (
      (bestDetails?.recipe_steps as Array<{
        instruction: string;
        step_number: number;
      }> | null) ?? []
    )
      .sort((a, b) => a.step_number - b.step_number)
      .map((item) => item.instruction);

    const diffSummary = await summarizeRecipeDiff(
      {
        title: best.title,
        ingredients: existingIngredients,
        steps: existingSteps,
      },
      {
        title,
        ingredients: cleanIngredients,
        steps,
      },
    );

    const topMatch: DuplicateMatchCard = {
      id: best.id,
      title: best.title,
      status: best.status,
      source_type: best.source_type,
      servings: bestDetails?.servings ?? 2,
      total_time_minutes: bestDetails?.total_time_minutes ?? null,
      created_at: best.created_at,
      similarity: Math.min(1, Math.max(0, best.similarity)),
      matchType: "semantic",
      diffSummary,
      ingredient_names: existingIngredients,
    };

    const otherMatches = candidates.slice(1).map((item) => ({
      id: item.id,
      title: item.title,
      status: item.status,
      created_at: item.created_at,
      similarity: Math.min(1, Math.max(0, item.similarity)),
    }));

    return NextResponse.json({
      hasDuplicate: true,
      topMatch,
      otherMatches,
    });
  } catch (error) {
    console.error("POST /api/recipes/check-duplicate error:", error);
    return NextResponse.json(
      {
        hasDuplicate: false,
        topMatch: null,
        otherMatches: [],
        warning: "Pengecekan kemiripan sementara dilewati.",
      },
      { status: 200 },
    );
  }
}
