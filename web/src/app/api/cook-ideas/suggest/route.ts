import { NextResponse } from "next/server";
import {
  GeminiCookIdeaError,
  suggestCookIdeasWithGemini,
} from "@/lib/ai/cook-ideas";
import {
  matchCollectionRecipes,
  type CollectionRecipeCandidate,
} from "@/lib/cook-ideas/match-collection";
import {
  SuggestCookIdeasRequestSchema,
  type CollectionMatchItem,
} from "@/lib/cook-ideas/options";
import { createClient } from "@/lib/supabase/server";
import type { RecipeStatus, SourceType } from "@/types/database";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Silakan masuk terlebih dahulu untuk mencari ide masakan." },
        { status: 401 },
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = SuggestCookIdeasRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Pilihan preferensi belum valid. Coba periksa kembali isianmu.",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const input = parsed.data;

    const collectionPromise: Promise<{
      matches: CollectionMatchItem[];
      totalCount: number;
    }> = input.skipCollection
      ? Promise.resolve({ matches: [], totalCount: 0 })
      : (async () => {
          try {
            const { data, error } = await supabase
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
                source_posts ( platform, thumbnail_url ),
                recipe_ingredients ( name, normalized_name ),
                recipe_tags ( tags ( name ) )
              `,
              )
              .order("created_at", { ascending: false });

            if (error) {
              console.error(
                "POST /api/cook-ideas/suggest collection query error:",
                error,
              );
              return { matches: [], totalCount: 0 };
            }

            const rows = data ?? [];
            const candidates: CollectionRecipeCandidate[] = rows.map((row) => {
              const sourcePost = Array.isArray(row.source_posts)
                ? row.source_posts[0] ?? null
                : (row.source_posts as {
                    platform?: string;
                    thumbnail_url?: string | null;
                  } | null);

              const ingredients =
                (row.recipe_ingredients as Array<{
                  name: string;
                  normalized_name?: string;
                }> | null) ?? [];

              const tagLinks =
                (row.recipe_tags as unknown as Array<{
                  tags: { name: string } | null;
                }> | null) ?? [];

              return {
                id: row.id,
                title: row.title,
                description: row.description,
                thumbnail_url:
                  row.thumbnail_url ?? sourcePost?.thumbnail_url ?? null,
                platform: sourcePost?.platform ?? null,
                servings: row.servings,
                total_time_minutes: row.total_time_minutes,
                status: row.status as RecipeStatus,
                source_type: row.source_type as SourceType,
                created_at: row.created_at,
                ingredients,
                tags: tagLinks
                  .map((link) => link.tags?.name)
                  .filter((name): name is string => Boolean(name)),
              };
            });

            return {
              matches: matchCollectionRecipes(candidates, input),
              totalCount: candidates.length,
            };
          } catch (collectionError) {
            console.error(
              "POST /api/cook-ideas/suggest collection match error:",
              collectionError,
            );
            return { matches: [], totalCount: 0 };
          }
        })();

    const [collectionResult, aiIdeas] = await Promise.all([
      collectionPromise,
      suggestCookIdeasWithGemini(input),
    ]);

    return NextResponse.json({
      collectionMatches: collectionResult.matches,
      aiIdeas,
      totalCollectionCount: collectionResult.totalCount,
    });
  } catch (error) {
    if (error instanceof GeminiCookIdeaError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }

    console.error("POST /api/cook-ideas/suggest error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat mencari ide masakan." },
      { status: 500 },
    );
  }
}
