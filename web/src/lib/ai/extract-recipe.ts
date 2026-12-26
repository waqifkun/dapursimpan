import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateText, Output, type ModelMessage } from "ai";
import { z } from "zod";
import { SourceTypeSchema, type ExtractedRecipe } from "@/types/database";

// Skema longgar khusus output mentah AI (misal AI kadang mengisi 0 alih-alih null);
// nilainya dinormalisasi lagi sebelum dikembalikan ke UI dan disimpan ke Postgres.
const AiRawRecipeSchema = z.object({
  title: z.string().min(1),
  description: z.string().nullable(),
  source_type: SourceTypeSchema,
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

const MULTIMODAL_MODEL_CHAIN = [
  "gemini-3-flash-preview",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
] as const;

const FLASH_REASONING_TIMEOUT_MS = 14_000;
const FLASH_LITE_TIMEOUT_MS = 16_000;
const SHORT_TEXT_RECONSTRUCTION_THRESHOLD = 80;

function supportsThinkingLevel(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  return !lower.includes("flash-lite") && /^gemini-(3(\.\d+)?|4)/.test(lower);
}

function getTimeoutForModel(modelId: string): number {
  return supportsThinkingLevel(modelId)
    ? FLASH_REASONING_TIMEOUT_MS
    : FLASH_LITE_TIMEOUT_MS;
}

const EXTRACTION_INSTRUCTIONS = `Kamu adalah asisten dapur Indonesia yang mengubah catatan, caption media sosial, transkrip suara, audio video masak, atau foto/screenshot masakan menjadi resep terstruktur yang rapi dan siap dimasak.

Aturan wajib:
1. Semua teks (judul, deskripsi, bahan, langkah, catatan) ditulis dalam Bahasa Indonesia yang ringkas, alami, dan jelas untuk pemula hingga juru masak rumahan. Jika sumber berbahasa Inggris atau bahasa lain, terjemahkan ke Bahasa Indonesia yang natural.
2. Tentukan source_type dengan jujur:
   - "extracted" jika teks, subtitle, atau audio voiceover kreator sudah menjelaskan bahan dan/atau cara memasak.
   - "ai_reconstructed" jika input hanya berupa foto makanan jadi, video ASMR tanpa penjelasan resep, judul singkat, atau daftar bahan tanpa langkah memasak sehingga kamu melengkapi takaran atau langkahnya.
3. Pisahkan setiap bahan menjadi:
   - name: nama bahan inti yang bersih dalam huruf kecil tanpa kata keterangan (contoh: "bawang putih", "daging ayam giling", "tepung maizena") agar mudah dicari berdasarkan isi kulkas.
   - amount: angka positif (contoh: 2, 0.5, 250) atau null jika takaran bersifat "secukupnya".
   - unit: satuan baku dapur Indonesia ("sdm", "sdt", "gram", "ml", "siung", "buah", "lembar", "batang", "butir", "ikat", atau null jika amount null).
   - notes: detail persiapan opsional (contoh: "cincang halus", "potong dadu", "secukupnya") atau null.
4. Pecah langkah masak menjadi urutan bernomor mulai dari 1 (step_number). Jika input hanya mencantumkan bahan atau visual tanpa langkah, lengkapi langkah memasak yang realistis. Jika suatu langkah menyebut durasi masak spesifik (misal "ungkep 15 menit" atau "rebus 3 menit"), isi timer_seconds dalam detik (900 atau 180); jika tidak, isi null.
5. Estimasi total_time_minutes secara realistis dan servings sebagai bilangan bulat positif (default 2 jika tidak disebutkan).
6. Berikan 2 sampai 5 tag singkat huruf kecil tanpa tanda pagar (contoh: "ayam", "15menit", "pedas", "tumis", "anak-kos").`;

export interface MediaBuffer {
  buffer: Buffer;
  mediaType: string;
}

export interface ExtractRecipeInput {
  postTitle?: string;
  caption?: string;
  subtitlesText?: string;
  authorHandle?: string;
  sourceUrl?: string;
  audio?: MediaBuffer;
  image?: MediaBuffer;
  images?: MediaBuffer[];
}

export class GeminiExtractionError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "GeminiExtractionError";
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

function classifyFinalError(error: unknown): GeminiExtractionError {
  const status = getErrorStatusCode(error);
  const rawMessage = error instanceof Error ? error.message.toLowerCase() : "";

  if (status === 401 || status === 403 || rawMessage.includes("api key")) {
    return new GeminiExtractionError(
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
    return new GeminiExtractionError(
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
    return new GeminiExtractionError(
      "Server Gemini sedang sibuk sementara (503). Klik Racik Jadi Resep sekali lagi dalam beberapa detik.",
      503,
    );
  }

  return new GeminiExtractionError(
    "Gagal membaca resep dari AI. Coba lagi beberapa saat atau gunakan tab Tulis Manual.",
    500,
  );
}

export async function extractRecipeWithGemini(
  input: ExtractRecipeInput,
): Promise<ExtractedRecipe> {
  const apiKey = (
    process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY
  )?.trim();

  if (!apiKey) {
    throw new GeminiExtractionError(
      "GEMINI_API_KEY belum diatur di web/.env.local. Tambahkan API key dari Google AI Studio terlebih dahulu.",
      500,
    );
  }

  const google = createGoogleGenerativeAI({ apiKey });
  const attachedImages: MediaBuffer[] = [
    ...(input.image ? [input.image] : []),
    ...(input.images ?? []),
  ];

  const combinedTextLength =
    (input.caption?.trim().length ?? 0) +
    (input.subtitlesText?.trim().length ?? 0);
  const isHeavyExtraction =
    Boolean(input.audio) ||
    attachedImages.length > 0 ||
    combinedTextLength < SHORT_TEXT_RECONSTRUCTION_THRESHOLD;

  const baseChain = isHeavyExtraction
    ? MULTIMODAL_MODEL_CHAIN
    : TEXT_MODEL_CHAIN;
  const configuredModel = isHeavyExtraction
    ? (process.env.GEMINI_MULTIMODAL_MODEL?.trim() ||
        process.env.GEMINI_MODEL?.trim())
    : process.env.GEMINI_MODEL?.trim();
  const modelChain = Array.from(
    new Set(configuredModel ? [configuredModel, ...baseChain] : baseChain),
  );

  const contentParts: Array<
    | { type: "text"; text: string }
    | { type: "file"; mediaType: string; data: Buffer }
  > = [];

  const textLines: string[] = [];
  if (input.sourceUrl) {
    textLines.push(`URL sumber postingan: ${input.sourceUrl}`);
  }
  if (input.authorHandle) {
    textLines.push(`Kreator: ${input.authorHandle}`);
  }
  if (input.postTitle && input.postTitle.trim().length > 0) {
    textLines.push(`Judul postingan: ${input.postTitle.trim()}`);
  }
  if (input.caption && input.caption.trim().length > 0) {
    textLines.push(`Caption / keterangan:\n${input.caption.trim()}`);
  }
  if (input.subtitlesText && input.subtitlesText.trim().length > 0) {
    textLines.push(`Transkrip subtitle video:\n${input.subtitlesText.trim()}`);
  }

  if (input.audio) {
    textLines.push(
      "Dengarkan audio voiceover terlampir dengan saksama untuk menangkap bahan, takaran, dan langkah memasak yang diucapkan kreator.",
    );
  }

  if (attachedImages.length > 0) {
    textLines.push(
      "Periksa juga gambar/frame masakan terlampir untuk membaca teks di layar atau mengenali bahan dan teknik masaknya. Jika tidak ada takaran pasti, perkirakan secara realistis dan tandai source_type sebagai ai_reconstructed.",
    );
  }

  if (textLines.length === 0) {
    textLines.push(
      "Analisis media masakan terlampir dan susun menjadi resep lengkap dalam Bahasa Indonesia.",
    );
  }

  contentParts.push({
    type: "text",
    text: textLines.join("\n\n"),
  });

  if (input.audio) {
    contentParts.push({
      type: "file",
      mediaType: input.audio.mediaType,
      data: input.audio.buffer,
    });
  }

  for (const img of attachedImages.slice(0, 4)) {
    contentParts.push({
      type: "file",
      mediaType: img.mediaType,
      data: img.buffer,
    });
  }

  const messages: ModelMessage[] = [
    {
      role: "user",
      content: contentParts,
    },
  ];

  let lastError: unknown = null;

  for (const modelId of modelChain) {
    try {
      const { output } = await generateText({
        model: google(modelId),
        instructions: EXTRACTION_INSTRUCTIONS,
        messages,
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
          schema: AiRawRecipeSchema,
        }),
      });

      const servings =
        output.servings !== null &&
        Number.isFinite(output.servings) &&
        output.servings >= 1
          ? Math.round(output.servings)
          : 2;

      const totalTimeMinutes =
        output.total_time_minutes !== null &&
        Number.isFinite(output.total_time_minutes) &&
        output.total_time_minutes > 0
          ? Math.round(output.total_time_minutes)
          : null;

      return {
        title: output.title.trim(),
        description: output.description?.trim() || null,
        source_type: output.source_type,
        servings,
        total_time_minutes: totalTimeMinutes,
        ingredients: output.ingredients
          .map((item) => {
            const hasPositiveAmount =
              item.amount !== null &&
              Number.isFinite(item.amount) &&
              item.amount > 0;
            const rawUnit = item.unit?.trim() || null;
            const rawNotes = item.notes?.trim() || null;

            return {
              name: item.name.trim(),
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
            instruction: step.instruction.trim(),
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
        ).slice(0, 6),
      };
    } catch (error) {
      lastError = error;
      console.warn(
        `Gemini model "${modelId}" failed (${getErrorStatusCode(error) ?? "unknown"}), trying next fallback...`,
      );
      if (!isRetryableModelFailure(error)) {
        break;
      }
    }
  }

  throw classifyFinalError(lastError);
}
