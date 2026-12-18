import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { embed, embedMany } from "ai";

export const DEFAULT_EMBEDDING_MODEL = "gemini-embedding-2";
export const EMBEDDING_DIMENSIONS = 768;
// Dikalibrasi dengan uji langsung gemini-embedding-2 (768 dim):
// resep sama/varian ~0.91-0.92, olahan beda dari bahan sama ~0.83, tidak terkait ~0.66-0.77.
export const DEFAULT_SIMILARITY_THRESHOLD = 0.86;

function getEmbeddingModel() {
  const apiKey = (
    process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY
  )?.trim();

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum diatur untuk membuat embedding resep.");
  }

  const google = createGoogleGenerativeAI({ apiKey });
  const modelId =
    process.env.GEMINI_EMBEDDING_MODEL?.trim() || DEFAULT_EMBEDDING_MODEL;

  return google.embeddingModel(modelId);
}

export function buildRecipeEmbeddingText(
  title: string,
  ingredientNames: string[],
): string {
  const cleanTitle = title.trim();
  const cleanIngredients = Array.from(
    new Set(
      ingredientNames
        .map((name) => name.trim().toLowerCase())
        .filter((name) => name.length > 0),
    ),
  );

  if (cleanIngredients.length === 0) {
    return cleanTitle;
  }

  return `${cleanTitle}\nBahan: ${cleanIngredients.join(", ")}`;
}

export async function generateRecipeEmbedding(text: string): Promise<number[]> {
  const { embedding } = await embed({
    model: getEmbeddingModel(),
    value: text,
    dimensions: EMBEDDING_DIMENSIONS,
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(15_000),
    providerOptions: {
      google: {
        taskType: "SEMANTIC_SIMILARITY",
      },
    },
  });

  return embedding;
}

export async function generateRecipeEmbeddingsBatch(
  texts: string[],
): Promise<number[][]> {
  if (texts.length === 0) return [];

  const { embeddings } = await embedMany({
    model: getEmbeddingModel(),
    values: texts,
    dimensions: EMBEDDING_DIMENSIONS,
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(20_000),
    providerOptions: {
      google: {
        taskType: "SEMANTIC_SIMILARITY",
      },
    },
  });

  return embeddings;
}

export function toPgVectorString(embedding: number[]): string {
  return `[${embedding.join(",")}]`;
}
