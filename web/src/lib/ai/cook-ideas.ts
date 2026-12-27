import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateText, Output } from "ai";
import { z } from "zod";
import {
  COOKING_STYLE_LABELS,
  CUISINE_STYLE_LABELS,
  DIETARY_LABELS,
  EQUIPMENT_LABELS,
  FLAVOR_PROFILE_LABELS,
  type AiCookIdea,
  type CookIdeaPreferences,
  type ExpandCookIdeaRequest,
  type SuggestCookIdeasRequest,
} from "@/lib/cook-ideas/options";
import type { ExtractedRecipe } from "@/types/database";

const AiRawSuggestionsSchema = z.object({
  ideas: z.array(
    z.object({
      title: z.string().min(1),
      tagline: z.string().min(1),
      cuisine_label: z.string().nullable(),
      style_label: z.string().nullable(),
      estimated_time_minutes: z.number().nullable(),
      servings: z.number().nullable(),
      equipment_used: z.array(z.string()).default([]),
      used_ingredients: z.array(z.string()).default([]),
      pantry_ingredients: z.array(z.string()).default([]),
      extra_ingredients: z.array(z.string()).default([]),
      difficulty: z.string().nullable(),
    }),
  ),
});

const AiRawFullRecipeSchema = z.object({
  title: z.string().min(1),
  description: z.string().nullable(),
  servings: z.number().nullable(),
  total_time_minutes: z.number().nullable(),
  ingredients: z.array(
    z.object({
      name: z.string(),
      amount: z.number().nullable(),
      unit: z.string().nullable(),
      notes: z.string().nullable(),
    }),
  ),
  steps: z.array(
    z.object({
      step_number: z.number().optional(),
      instruction: z.string(),
      timer_seconds: z.number().nullable(),
    }),
  ),
  tags: z.array(z.string()).default([]),
});

const TEXT_MODEL_CHAIN = [
  "gemini-3.5-flash-lite",
  "gemini-3-flash-preview",
  "gemini-3.1-flash-lite",
] as const;

const FLASH_REASONING_TIMEOUT_MS = 14_000;
const FLASH_LITE_TIMEOUT_MS = 16_000;

function supportsThinkingLevel(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  return !lower.includes("flash-lite") && /^gemini-(3(\.\d+)?|4)/.test(lower);
}

function getTimeoutForModel(modelId: string): number {
  return supportsThinkingLevel(modelId)
    ? FLASH_REASONING_TIMEOUT_MS
    : FLASH_LITE_TIMEOUT_MS;
}

export class GeminiCookIdeaError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "GeminiCookIdeaError";
    this.statusCode = statusCode;
  }
}

function getErrorStatusCode(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const err = error as {
    statusCode?: number;
    lastError?: { statusCode?: number };
    data?: { error?: { code?: number } };
  };
  return err.statusCode ?? err.lastError?.statusCode ?? err.data?.error?.code;
}

function isRetryableModelFailure(error: unknown): boolean {
  const status = getErrorStatusCode(error);
  if (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    status === 404
  ) {
    return true;
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      error.name === "TimeoutError" ||
      error.name === "AbortError" ||
      error.name === "AI_NoObjectGeneratedError" ||
      msg.includes("no object generated") ||
      msg.includes("high demand") ||
      msg.includes("unavailable") ||
      msg.includes("overloaded") ||
      msg.includes("quota") ||
      msg.includes("rate limit")
    );
  }
  return false;
}

function classifyFinalError(error: unknown): GeminiCookIdeaError {
  const status = getErrorStatusCode(error);
  const rawMessage = error instanceof Error ? error.message.toLowerCase() : "";

  if (status === 401 || status === 403 || rawMessage.includes("api key")) {
    return new GeminiCookIdeaError(
      "GEMINI_API_KEY tidak valid atau ditolak Google AI Studio. Periksa kembali kunci API di web/.env.local.",
      401,
    );
  }

  if (
    status === 429 ||
    rawMessage.includes("quota") ||
    rawMessage.includes("rate limit") ||
    rawMessage.includes("resource_exhausted")
  ) {
    return new GeminiCookIdeaError(
      "Kuota gratis Gemini sedang mencapai batas sementara (429). Tunggu sekitar 1 menit lalu coba lagi.",
      429,
    );
  }

  if (
    status === 503 ||
    rawMessage.includes("high demand") ||
    rawMessage.includes("unavailable") ||
    rawMessage.includes("overloaded") ||
    (error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError"))
  ) {
    return new GeminiCookIdeaError(
      "Server Gemini sedang sibuk sementara (503). Coba klik sekali lagi dalam beberapa detik.",
      503,
    );
  }

  return new GeminiCookIdeaError(
    "Gagal meracik ide masakan saat ini. Coba ulangi beberapa saat lagi.",
    500,
  );
}

function getGoogleClient() {
  const apiKey = (
    process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY
  )?.trim();

  if (!apiKey) {
    throw new GeminiCookIdeaError(
      "GEMINI_API_KEY belum diatur di web/.env.local. Tambahkan API key dari Google AI Studio terlebih dahulu.",
      500,
    );
  }

  return createGoogleGenerativeAI({ apiKey });
}

function getModelChain(): string[] {
  const configuredModel = process.env.GEMINI_MODEL?.trim();
  return Array.from(
    new Set(
      configuredModel
        ? [configuredModel, ...TEXT_MODEL_CHAIN]
        : TEXT_MODEL_CHAIN,
    ),
  );
}

function formatPreferencesSummary(preferences: CookIdeaPreferences): string {
  const styles =
    preferences.cookingStyles.length > 0
      ? preferences.cookingStyles
          .map((id) => COOKING_STYLE_LABELS[id])
          .join(", ")
      : "Bebas";

  const flavors =
    preferences.flavorProfiles.length > 0
      ? preferences.flavorProfiles
          .map((id) => FLAVOR_PROFILE_LABELS[id])
          .join(", ")
      : "Bebas";

  const cuisines =
    preferences.cuisineStyles.length > 0
      ? preferences.cuisineStyles
          .map((id) => CUISINE_STYLE_LABELS[id])
          .join(", ")
      : "Bebas / Campur";

  const equipment =
    preferences.equipment.length > 0
      ? preferences.equipment.map((id) => EQUIPMENT_LABELS[id]).join(", ")
      : "Peralatan dapur rumah standar";

  const ingredients =
    preferences.ingredients.length > 0
      ? preferences.ingredients.join(", ")
      : "Belum disebutkan (sarankan ide rumahan dari bahan sehari-hari yang mudah didapat)";

  const dietary =
    preferences.dietaryTags.length > 0
      ? preferences.dietaryTags.map((id) => DIETARY_LABELS[id]).join(", ")
      : "Tidak ada pantangan khusus";

  const maxTimeText =
    preferences.maxTime === "quick"
      ? "Kilat, maksimal 15 menit"
      : preferences.maxTime === "medium"
        ? "Santai, maksimal 30 menit"
        : "Bebas";

  const strictnessText =
    preferences.ingredientStrictness === "strict"
      ? "KETAT (hanya gunakan bahan yang tersedia dan bumbu dasar jika diizinkan; extra_ingredients WAJIB kosong [])"
      : "FLEKSIBEL (boleh menambah maksimal 1 sampai 2 bahan tambahan murah yang mudah dibeli di warung Indonesia)";

  const pantryText = preferences.assumePantryBasics
    ? "YA (anggap garam, gula, minyak goreng, bawang merah, bawang putih, merica, kecap manis, kaldu bubuk, dan air tersedia)"
    : "TIDAK (jangan menganggap bawang/kecap/kaldu tersedia kecuali disebutkan pengguna)";

  return [
    `- Mode kejutan / bebas: ${preferences.surpriseMode ? "Ya" : "Tidak"}`,
    `- Tekstur / cara olah: ${styles}`,
    `- Profil rasa: ${flavors}`,
    `- Gaya masakan negara: ${cuisines}`,
    `- Alat masak yang tersedia: ${equipment}`,
    `- Bahan utama yang dimiliki pengguna: ${ingredients}`,
    `- Asumsi bumbu dasar dapur: ${pantryText}`,
    `- Mode ketat bahan: ${strictnessText}`,
    `- Batas waktu masak: ${maxTimeText}`,
    `- Jumlah porsi: ${preferences.servings} porsi`,
    `- Pantangan / preferensi: ${dietary}`,
    preferences.avoidText.trim().length > 0
      ? `- Bahan yang wajib dihindari: ${preferences.avoidText.trim()}`
      : "- Bahan yang wajib dihindari: Tidak ada",
  ].join("\n");
}

function cleanText(value: string): string {
  return value.replace(/—/g, ",").replace(/\*\*/g, "").trim();
}

const SUGGEST_INSTRUCTIONS = `Kamu adalah asisten chef rumahan Indonesia yang membantu pengguna memutuskan mau masak apa hari ini dari bahan dan alat yang benar-benar ada di dapurnya.

Aturan wajib:
1. Tulis semua teks dalam Bahasa Indonesia yang alami, hangat, jelas, dan tanpa emoji, tanpa markdown, dan tanpa tanda pisah panjang.
2. Berikan TEPAT 3 ide menu masakan yang BERBEDA gaya atau teknik satu sama lain agar pengguna punya pilihan nyata.
3. Hormati ALAT MASAK yang tersedia secara ketat. Contoh: jika hanya punya Rice Cooker, jangan menyarankan menggoreng deep-fry di wajan atau memanggang di oven.
4. Hormati MODE KETAT BAHAN:
   - Jika KETAT dan pengguna sudah memberi daftar bahan: WAJIB hanya memakai bahan dari daftar pengguna (+ bumbu dasar jika diizinkan). Field extra_ingredients WAJIB berupa array kosong [].
   - Jika FLEKSIBEL: boleh menambah maksimal 1 sampai 2 bahan pelengkap umum yang mudah dicari di warung/minimarket Indonesia, dan tulis jelas di extra_ingredients.
5. Adaptasi gaya masakan negara: Jika pengguna memilih gaya masakan tertentu (misalnya Jepang, Korea, Western, Chinese, Thailand, atau Timur Tengah) dengan bahan terbatas atau mode ketat, racik versi ADAPTASI RUMAHAN yang cerdas dari bahan yang ada (contoh: saus teriyaki rumahan dari kecap manis, bawang putih, dan gula). Jangan memaksa bahan impor khusus yang tidak dimiliki pengguna.
6. Halal secara default (hindari babi dan alkohol kecuali pengguna sendiri menuliskannya). Patuhi semua pantangan dan bahan yang wajib dihindari.
7. Hormati batas waktu masak (quick <= 15 menit, medium <= 30 menit) dan jumlah porsi.
8. Jika ada daftar menu yang harus dihindari (excludeTitles), jangan mengulang judul atau hidangan yang sama persis.
9. Isi field difficulty ("Mudah" atau "Sedang") secara realistis.`;

export async function suggestCookIdeasWithGemini(
  input: SuggestCookIdeasRequest,
): Promise<AiCookIdea[]> {
  const google = getGoogleClient();
  const modelChain = getModelChain();

  const excludeBlock =
    input.excludeTitles.length > 0
      ? `\n\nJangan ulangi ide menu berikut ini:\n${input.excludeTitles.map((t) => `- ${t}`).join("\n")}`
      : "";

  const prompt = `Berikan tepat 3 ide masakan berdasarkan kondisi dapur pengguna berikut:

${formatPreferencesSummary(input)}${excludeBlock}`;

  let lastError: unknown = null;

  for (const modelId of modelChain) {
    try {
      const { output } = await generateText({
        model: google(modelId),
        instructions: SUGGEST_INSTRUCTIONS,
        prompt,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(getTimeoutForModel(modelId)),
        ...(supportsThinkingLevel(modelId)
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
        output: Output.object({
          schema: AiRawSuggestionsSchema,
        }),
      });

      const normalized: AiCookIdea[] = output.ideas
        .map((idea): AiCookIdea => {
          const maxCap =
            input.maxTime === "quick"
              ? 15
              : input.maxTime === "medium"
                ? 30
                : 180;
          const rawTime =
            idea.estimated_time_minutes !== null &&
            Number.isFinite(idea.estimated_time_minutes) &&
            idea.estimated_time_minutes > 0
              ? Math.round(idea.estimated_time_minutes)
              : input.maxTime === "quick"
                ? 15
                : 25;

          const servings =
            idea.servings !== null &&
            Number.isFinite(idea.servings) &&
            idea.servings >= 1
              ? Math.round(idea.servings)
              : input.servings;

          const rawDiff = (idea.difficulty ?? "").toLowerCase();
          const difficulty: "Mudah" | "Sedang" = rawDiff.includes("sedang")
            ? "Sedang"
            : "Mudah";

          const extraClean =
            input.ingredientStrictness === "strict" &&
            input.ingredients.length > 0
              ? []
              : idea.extra_ingredients
                  .map((item) => cleanText(item))
                  .filter(Boolean)
                  .slice(0, 2);

          return {
            title: cleanText(idea.title),
            tagline: cleanText(idea.tagline),
            cuisine_label: cleanText(idea.cuisine_label || "Rumahan"),
            style_label: cleanText(idea.style_label || "Praktis"),
            estimated_time_minutes: Math.min(rawTime, maxCap),
            servings,
            equipment_used: idea.equipment_used
              .map((item) => cleanText(item))
              .filter(Boolean)
              .slice(0, 4),
            used_ingredients: idea.used_ingredients
              .map((item) => cleanText(item))
              .filter(Boolean),
            pantry_ingredients: idea.pantry_ingredients
              .map((item) => cleanText(item))
              .filter(Boolean),
            extra_ingredients: extraClean,
            difficulty,
          };
        })
        .filter((idea) => idea.title.length > 0 && idea.tagline.length > 0)
        .slice(0, 3);

      if (normalized.length > 0) {
        return normalized;
      }
    } catch (error) {
      lastError = error;
      console.warn(
        `Gemini cook ideas model "${modelId}" failed (${getErrorStatusCode(error) ?? "unknown"}), trying fallback...`,
      );
      if (!isRetryableModelFailure(error)) {
        break;
      }
    }
  }

  throw classifyFinalError(lastError);
}

const EXPAND_INSTRUCTIONS = `Kamu adalah asisten chef rumahan Indonesia yang menyusun resep lengkap, akurat, dan mudah diikuti dari ide menu yang dipilih pengguna.

Aturan wajib:
1. Semua teks ditulis dalam Bahasa Indonesia yang jelas, praktis, dan tanpa emoji, tanpa markdown, dan tanpa tanda pisah panjang.
2. Pisahkan setiap bahan menjadi:
   - name: nama bahan inti yang bersih dalam huruf kecil tanpa kata keterangan (contoh: "bawang putih", "dada ayam", "kecap manis").
   - amount: angka positif realistis sesuai jumlah porsi pengguna (contoh: 2, 0.5, 250) atau null jika takarannya "secukupnya".
   - unit: satuan dapur Indonesia yang umum ("sdm", "sdt", "gram", "ml", "siung", "buah", "lembar", "batang", "butir", "ikat", atau null jika amount null).
   - notes: detail persiapan opsional (contoh: "cincang halus", "potong dadu", "secukupnya", "opsional") atau null.
3. Susun langkah memasak secara berurutan mulai dari step_number 1. Sesuaikan teknik langkah secara EKSPLISIT dengan alat masak yang tersedia (misal tombol Cook/Warm pada Rice Cooker, suhu dan menit pada Air Fryer).
4. Jika sebuah langkah punya durasi masak tertentu (misal "tumis 3 menit" atau "masak 15 menit"), isi timer_seconds dalam detik (180 atau 900); jika tidak, isi null.
5. Patuhi mode ketat bahan, asumsi bumbu dasar, pantangan, dan jumlah porsi pengguna. Halal secara default.
6. Berikan 2 sampai 5 tag singkat huruf kecil tanpa tanda pagar (contoh: "ayam", "jepang", "15menit", "rice-cooker").`;

export async function generateFullRecipeFromIdeaWithGemini(
  input: ExpandCookIdeaRequest,
): Promise<ExtractedRecipe> {
  const google = getGoogleClient();
  const modelChain = getModelChain();
  const { idea, preferences } = input;

  const prompt = `Susun resep lengkap dan siap dimasak untuk menu berikut:

Judul menu: ${idea.title}
Deskripsi singkat: ${idea.tagline}
Gaya masakan: ${idea.cuisine_label} · ${idea.style_label}
Estimasi waktu: ${idea.estimated_time_minutes} menit
Alat yang dipakai: ${idea.equipment_used.join(", ") || "Sesuai daftar alat"}
Bahan dari pengguna: ${idea.used_ingredients.join(", ") || "-"}
Bumbu dasar: ${idea.pantry_ingredients.join(", ") || "-"}
Bahan tambahan: ${idea.extra_ingredients.join(", ") || "Tidak ada"}

Kondisi dapur pengguna:
${formatPreferencesSummary(preferences)}`;

  let lastError: unknown = null;

  for (const modelId of modelChain) {
    try {
      const { output } = await generateText({
        model: google(modelId),
        instructions: EXPAND_INSTRUCTIONS,
        prompt,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(getTimeoutForModel(modelId)),
        ...(supportsThinkingLevel(modelId)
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
        output: Output.object({
          schema: AiRawFullRecipeSchema,
        }),
      });

      const servings =
        preferences.servings >= 1
          ? preferences.servings
          : output.servings !== null &&
              Number.isFinite(output.servings) &&
              output.servings >= 1
            ? Math.round(output.servings)
            : 2;

      const totalTimeMinutes =
        output.total_time_minutes !== null &&
        Number.isFinite(output.total_time_minutes) &&
        output.total_time_minutes > 0
          ? Math.round(output.total_time_minutes)
          : idea.estimated_time_minutes;

      return {
        title: cleanText(output.title || idea.title),
        description: output.description ? cleanText(output.description) : idea.tagline,
        source_type: "ai_reconstructed",
        servings,
        total_time_minutes: totalTimeMinutes,
        ingredients: output.ingredients
          .map((item) => {
            const hasPositiveAmount =
              item.amount !== null &&
              Number.isFinite(item.amount) &&
              item.amount > 0;
            const rawUnit = item.unit?.trim() || null;
            const rawNotes = item.notes ? cleanText(item.notes) || null : null;

            return {
              name: cleanText(item.name).toLowerCase(),
              amount: hasPositiveAmount ? item.amount : null,
              unit: hasPositiveAmount ? rawUnit : null,
              notes:
                !hasPositiveAmount &&
                rawUnit &&
                rawUnit.toLowerCase().includes("secukupnya") &&
                !rawNotes
                  ? rawUnit
                  : rawNotes,
            };
          })
          .filter((item) => item.name.length > 0),
        steps: output.steps
          .map((step) => ({
            instruction: cleanText(step.instruction),
            timer_seconds:
              step.timer_seconds !== null &&
              Number.isFinite(step.timer_seconds) &&
              step.timer_seconds > 0
                ? Math.round(step.timer_seconds)
                : null,
          }))
          .filter((step) => step.instruction.length > 0)
          .map((step, index) => ({
            step_number: index + 1,
            instruction: step.instruction,
            timer_seconds: step.timer_seconds,
          })),
        tags: Array.from(
          new Set(
            output.tags
              .map((tag) => tag.toLowerCase().replace(/^#+/, "").trim())
              .filter((tag) => tag.length > 0 && tag.length <= 32),
          ),
        ).slice(0, 5),
      };
    } catch (error) {
      lastError = error;
      console.warn(
        `Gemini full recipe model "${modelId}" failed (${getErrorStatusCode(error) ?? "unknown"}), trying fallback...`,
      );
      if (!isRetryableModelFailure(error)) {
        break;
      }
    }
  }

  throw classifyFinalError(lastError);
}
