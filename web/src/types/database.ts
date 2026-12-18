import { z } from "zod";

export const PlatformSchema = z.enum(["tiktok", "instagram", "youtube", "manual"]);
export type Platform = z.infer<typeof PlatformSchema>;

export const ExtractionStatusSchema = z.enum([
  "pending",
  "processing",
  "completed",
  "failed",
]);
export type ExtractionStatus = z.infer<typeof ExtractionStatusSchema>;

export const SourceTypeSchema = z.enum([
  "extracted",
  "ai_reconstructed",
  "manual",
]);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const RecipeStatusSchema = z.enum(["saved", "cooked", "favorite"]);
export type RecipeStatus = z.infer<typeof RecipeStatusSchema>;

export const ExtractedIngredientSchema = z.object({
  name: z.string().min(1),
  amount: z.number().nonnegative().nullable(),
  unit: z.string().nullable(),
  notes: z.string().nullable(),
});

export const ExtractedStepSchema = z.object({
  step_number: z.number().int().positive(),
  instruction: z.string().min(1),
  timer_seconds: z.number().int().positive().nullable(),
});

export const ExtractedRecipeSchema = z.object({
  title: z.string().min(1),
  description: z.string().nullable(),
  source_type: SourceTypeSchema,
  servings: z.number().int().positive().default(2),
  total_time_minutes: z.number().int().nonnegative().nullable(),
  ingredients: z.array(ExtractedIngredientSchema),
  steps: z.array(ExtractedStepSchema),
  tags: z.array(z.string().min(1)).default([]),
});
export type ExtractedRecipe = z.infer<typeof ExtractedRecipeSchema>;

export interface SourcePostRow {
  id: string;
  canonical_url: string;
  original_url: string | null;
  platform: Platform;
  raw_caption: string | null;
  audio_transcript: string | null;
  thumbnail_url: string | null;
  author_handle: string | null;
  extraction_status: ExtractionStatus;
  error_message: string | null;
  ai_raw_output: ExtractedRecipe | null;
  created_at: string;
  updated_at: string;
}

export interface RecipeRow {
  id: string;
  user_id: string;
  source_post_id: string | null;
  title: string;
  description: string | null;
  source_type: SourceType;
  servings: number;
  total_time_minutes: number | null;
  status: RecipeStatus;
  thumbnail_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface SimilarRecipeMatch {
  id: string;
  title: string;
  status: RecipeStatus;
  source_type: SourceType;
  thumbnail_url: string | null;
  created_at: string;
  similarity: number;
}
