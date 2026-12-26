import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateText } from "ai";

const DIFF_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3-flash-preview",
];

export interface RecipeCompareSnapshot {
  title: string;
  ingredients: string[];
  steps?: string[];
}

function buildDeterministicDiff(
  existing: RecipeCompareSnapshot,
  incoming: RecipeCompareSnapshot,
): string {
  const oldSet = new Set(
    existing.ingredients.map((item) => item.trim().toLowerCase()).filter(Boolean),
  );
  const newList = Array.from(
    new Set(
      incoming.ingredients
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean),
    ),
  );
  const newSet = new Set(newList);

  const added = newList.filter((item) => !oldSet.has(item));
  const missing = [...oldSet].filter((item) => !newSet.has(item));

  if (added.length > 0 && missing.length > 0) {
    return `Resep baru menambahkan ${added.slice(0, 3).join(", ")}, tanpa ${missing.slice(0, 2).join(", ")}.`;
  }
  if (added.length > 0) {
    return `Resep baru menambahkan ${added.slice(0, 4).join(", ")} dibanding resep lamamu.`;
  }
  if (missing.length > 0) {
    return `Versi baru ini lebih ringkas karena tidak memakai ${missing.slice(0, 3).join(", ")}.`;
  }
  return "Daftar bahan utamanya hampir sama persis dengan resep yang sudah kamu simpan.";
}

export async function summarizeRecipeDiff(
  existing: RecipeCompareSnapshot,
  incoming: RecipeCompareSnapshot,
): Promise<string> {
  const apiKey = (
    process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY
  )?.trim();

  if (!apiKey) {
    return buildDeterministicDiff(existing, incoming);
  }

  const google = createGoogleGenerativeAI({ apiKey });
  const prompt = `Bandingkan dua resep ini secara singkat dalam 1 sampai 2 kalimat Bahasa Indonesia yang langsung pada intinya (tanpa bullet, tanpa markdown, tanpa tanda pisah panjang). Sebutkan perbedaan bahan utama, bumbu, atau teknik masaknya.

Resep lama yang sudah disimpan:
Judul: ${existing.title}
Bahan: ${existing.ingredients.join(", ") || "-"}
${existing.steps && existing.steps.length > 0 ? `Ringkasan langkah: ${existing.steps.slice(0, 4).join(" | ")}` : ""}

Resep baru yang akan masuk:
Judul: ${incoming.title}
Bahan: ${incoming.ingredients.join(", ") || "-"}
${incoming.steps && incoming.steps.length > 0 ? `Ringkasan langkah: ${incoming.steps.slice(0, 4).join(" | ")}` : ""}`;

  for (const modelId of DIFF_FALLBACK_MODELS) {
    try {
      const useLowThinking = !modelId.includes("flash-lite");
      const { text } = await generateText({
        model: google(modelId),
        prompt,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(10_000),
        ...(useLowThinking
          ? {
              providerOptions: {
                google: {
                  thinkingConfig: {
                    thinkingLevel: "low" as const,
                  },
                },
              },
            }
          : {}),
      });

      const cleaned = text
        .replace(/—/g, ",")
        .replace(/\*\*/g, "")
        .replace(/\s+/g, " ")
        .trim();

      if (cleaned.length > 0) {
        return cleaned;
      }
    } catch {
      // Lanjut ke model fallback berikutnya atau fallback deterministik.
    }
  }

  return buildDeterministicDiff(existing, incoming);
}
