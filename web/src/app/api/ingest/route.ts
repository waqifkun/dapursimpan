import { NextResponse } from "next/server";
import { z } from "zod";
import {
  extractRecipeWithGemini,
  GeminiExtractionError,
} from "@/lib/ai/extract-recipe";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { extractSharedUrl } from "@/lib/url";
import { ExtractedRecipeSchema, type Platform } from "@/types/database";

const IngestPayloadSchema = z.object({
  url: z.string().trim().min(8),
});

interface WorkerResponse {
  ok: boolean;
  canonical_url?: string | null;
  platform?: Platform;
  title?: string | null;
  raw_caption?: string | null;
  subtitles_text?: string | null;
  author_handle?: string | null;
  thumbnail_url?: string | null;
  duration_seconds?: number | null;
  media_stage?: "caption" | "subtitles" | "audio" | "keyframes" | "thumbnail" | null;
  audio_base64?: string | null;
  audio_mime_type?: string | null;
  keyframes?: Array<{ mime_type: string; data_base64: string }>;
  code?: string | null;
  error?: string | null;
}

async function tryPublicOembed(
  url: string,
  platform: Platform,
): Promise<{ title?: string; author?: string; thumbnailUrl?: string } | null> {
  let endpoint: string | null = null;
  if (platform === "youtube") {
    endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
  } else if (platform === "tiktok") {
    endpoint = `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`;
  }

  if (!endpoint) return null;

  try {
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
    if (!data.title) return null;
    return {
      title: data.title,
      author: data.author_name,
      thumbnailUrl: data.thumbnail_url,
    };
  } catch {
    return null;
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
        { error: "Silakan masuk terlebih dahulu untuk menarik resep dari URL." },
        { status: 401 },
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsedBody = IngestPayloadSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: "Masukkan URL postingan TikTok, Instagram, atau YouTube yang valid." },
        { status: 400 },
      );
    }

    const parsedUrl = extractSharedUrl({ url: parsedBody.data.url });
    if (!parsedUrl) {
      return NextResponse.json(
        { error: "Tautan tidak valid. Pastikan diawali http:// atau https://." },
        { status: 400 },
      );
    }

    const admin = createAdminClient();

    // Cek cache source_posts terlebih dahulu pada URL awal
    const { data: initialCached } = await admin
      .from("source_posts")
      .select("id, canonical_url, platform, raw_caption, thumbnail_url, ai_raw_output, extraction_status")
      .eq("canonical_url", parsedUrl.normalizedUrl)
      .maybeSingle();

    if (
      initialCached &&
      initialCached.extraction_status === "completed" &&
      initialCached.ai_raw_output
    ) {
      const validatedCached = ExtractedRecipeSchema.safeParse(
        initialCached.ai_raw_output,
      );
      if (validatedCached.success) {
        return NextResponse.json({
          ok: true,
          cached: true,
          recipe: validatedCached.data,
          rawCaption: initialCached.raw_caption ?? "",
          sourcePost: {
            id: initialCached.id,
            canonical_url: initialCached.canonical_url,
            platform: initialCached.platform,
            thumbnail_url: initialCached.thumbnail_url,
            media_stage: "cache",
          },
        });
      }
    }

    const workerBaseUrl = (
      process.env.WORKER_URL?.trim() || "http://localhost:8000"
    ).replace(/\/+$/, "");
    const workerSecret = process.env.WORKER_SHARED_SECRET?.trim();

    let workerResult: WorkerResponse | null = null;
    let workerUnreachable = false;

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (workerSecret) {
        headers["X-Worker-Secret"] = workerSecret;
      }

      const workerResponse = await fetch(`${workerBaseUrl}/extract-url`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          url: parsedUrl.normalizedUrl,
          mode: "auto",
        }),
        signal: AbortSignal.timeout(55_000),
      });

      if (workerResponse.status === 401) {
        return NextResponse.json(
          {
            ok: false,
            fallbackRequired: true,
            code: "WORKER_AUTH_MISMATCH",
            error:
              "WORKER_SHARED_SECRET tidak cocok dengan worker Python. Gunakan form fallback di bawah atau periksa env.",
            canonicalUrl: parsedUrl.normalizedUrl,
            platform: parsedUrl.platform,
          },
          { status: 200 },
        );
      }

      workerResult = (await workerResponse.json().catch(() => null)) as WorkerResponse | null;
    } catch {
      workerUnreachable = true;
    }

    // Fallback ringan bila worker Python belum dijalankan secara lokal
    if (workerUnreachable || !workerResult) {
      const oembed = await tryPublicOembed(
        parsedUrl.normalizedUrl,
        parsedUrl.platform,
      );

      if (oembed?.title) {
        const recipe = await extractRecipeWithGemini({
          postTitle: oembed.title,
          authorHandle: oembed.author,
          sourceUrl: parsedUrl.normalizedUrl,
        });

        return NextResponse.json({
          ok: true,
          cached: false,
          workerFallbackNotice:
            "Worker yt-dlp sedang offline, jadi resep diracik dari judul publik oEmbed. Sesuaikan lagi takarannya sebelum disimpan.",
          recipe,
          rawCaption: oembed.title,
          sourcePost: {
            id: null,
            canonical_url: parsedUrl.normalizedUrl,
            platform: parsedUrl.platform,
            thumbnail_url: oembed.thumbnailUrl ?? null,
            media_stage: "oembed",
          },
        });
      }

      return NextResponse.json(
        {
          ok: false,
          fallbackRequired: true,
          code: "WORKER_OFFLINE",
          error:
            "Worker yt-dlp belum aktif di server/lokal, jadi postingan belum bisa ditarik otomatis. Tempel caption atau unggah screenshot videonya di bawah.",
          canonicalUrl: parsedUrl.normalizedUrl,
          platform: parsedUrl.platform,
        },
        { status: 200 },
      );
    }

    if (!workerResult.ok) {
      return NextResponse.json(
        {
          ok: false,
          fallbackRequired: true,
          code: workerResult.code ?? "EXTRACTION_FAILED",
          error:
            workerResult.error ??
            "Tautan tidak dapat ditarik otomatis. Tempel caption atau unggah screenshot di bawah.",
          canonicalUrl: workerResult.canonical_url ?? parsedUrl.normalizedUrl,
          platform: workerResult.platform ?? parsedUrl.platform,
        },
        { status: 200 },
      );
    }

    const finalCanonicalUrl =
      workerResult.canonical_url ?? parsedUrl.normalizedUrl;
    const finalPlatform = workerResult.platform ?? parsedUrl.platform;

    // Cek cache sekali lagi jika short link ternyata resolve ke URL yang sudah ada
    if (finalCanonicalUrl !== parsedUrl.normalizedUrl) {
      const { data: resolvedCached } = await admin
        .from("source_posts")
        .select("id, canonical_url, platform, raw_caption, thumbnail_url, ai_raw_output, extraction_status")
        .eq("canonical_url", finalCanonicalUrl)
        .maybeSingle();

      if (
        resolvedCached &&
        resolvedCached.extraction_status === "completed" &&
        resolvedCached.ai_raw_output
      ) {
        const validatedCached = ExtractedRecipeSchema.safeParse(
          resolvedCached.ai_raw_output,
        );
        if (validatedCached.success) {
          return NextResponse.json({
            ok: true,
            cached: true,
            recipe: validatedCached.data,
            rawCaption: resolvedCached.raw_caption ?? "",
            sourcePost: {
              id: resolvedCached.id,
              canonical_url: resolvedCached.canonical_url,
              platform: resolvedCached.platform,
              thumbnail_url: resolvedCached.thumbnail_url,
              media_stage: "cache",
            },
          });
        }
      }
    }

    const audio =
      workerResult.audio_base64 && workerResult.audio_mime_type
        ? {
            buffer: Buffer.from(workerResult.audio_base64, "base64"),
            mediaType: workerResult.audio_mime_type,
          }
        : undefined;

    const images = (workerResult.keyframes ?? [])
      .filter((frame) => frame.data_base64 && frame.mime_type)
      .map((frame) => ({
        buffer: Buffer.from(frame.data_base64, "base64"),
        mediaType: frame.mime_type,
      }));

    const recipe = await extractRecipeWithGemini({
      postTitle: workerResult.title ?? undefined,
      caption: workerResult.raw_caption ?? undefined,
      subtitlesText: workerResult.subtitles_text ?? undefined,
      authorHandle: workerResult.author_handle ?? undefined,
      sourceUrl: finalCanonicalUrl,
      audio,
      images,
    });

    const { data: savedSource } = await admin
      .from("source_posts")
      .upsert(
        {
          canonical_url: finalCanonicalUrl,
          original_url: parsedUrl.rawUrl,
          platform: finalPlatform,
          raw_caption: workerResult.raw_caption ?? workerResult.title ?? null,
          audio_transcript: workerResult.subtitles_text ?? null,
          thumbnail_url: workerResult.thumbnail_url ?? null,
          author_handle: workerResult.author_handle ?? null,
          extraction_status: "completed",
          error_message: null,
          ai_raw_output: recipe,
        },
        { onConflict: "canonical_url" },
      )
      .select("id, canonical_url, platform, thumbnail_url")
      .maybeSingle();

    return NextResponse.json({
      ok: true,
      cached: false,
      recipe,
      rawCaption: workerResult.raw_caption ?? workerResult.title ?? "",
      sourcePost: {
        id: savedSource?.id ?? null,
        canonical_url: savedSource?.canonical_url ?? finalCanonicalUrl,
        platform: savedSource?.platform ?? finalPlatform,
        thumbnail_url: savedSource?.thumbnail_url ?? workerResult.thumbnail_url ?? null,
        media_stage: workerResult.media_stage ?? "caption",
      },
    });
  } catch (error) {
    console.error("POST /api/ingest error:", error);
    if (error instanceof GeminiExtractionError) {
      return NextResponse.json(
        {
          ok: false,
          fallbackRequired: true,
          error: error.message,
        },
        { status: error.statusCode },
      );
    }

    return NextResponse.json(
      {
        ok: false,
        fallbackRequired: true,
        error:
          "Gagal memproses URL secara otomatis. Tempel caption atau unggah screenshot di bawah.",
      },
      { status: 500 },
    );
  }
}
