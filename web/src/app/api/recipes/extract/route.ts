import { NextResponse } from "next/server";
import {
  extractRecipeWithGemini,
  GeminiExtractionError,
} from "@/lib/ai/extract-recipe";
import { createClient } from "@/lib/supabase/server";
import { normalizeSocialUrl } from "@/lib/url";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Silakan masuk terlebih dahulu untuk meracik resep." },
        { status: 401 },
      );
    }

    const contentType = request.headers.get("content-type") ?? "";
    let caption = "";
    let rawSourceUrl = "";
    let imagePayload:
      | { buffer: Buffer; mediaType: "image/jpeg" | "image/png" | "image/webp" }
      | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      caption = String(formData.get("caption") ?? "").trim();
      rawSourceUrl = String(formData.get("sourceUrl") ?? "").trim();

      const imageEntry = formData.get("image");
      if (imageEntry instanceof File && imageEntry.size > 0) {
        if (imageEntry.size > MAX_IMAGE_BYTES) {
          return NextResponse.json(
            { error: "Ukuran gambar maksimal 4 MB." },
            { status: 400 },
          );
        }

        if (!ALLOWED_MIME_TYPES.has(imageEntry.type)) {
          return NextResponse.json(
            { error: "Format gambar harus JPG, PNG, atau WebP." },
            { status: 400 },
          );
        }

        const arrayBuffer = await imageEntry.arrayBuffer();
        imagePayload = {
          buffer: Buffer.from(arrayBuffer),
          mediaType: imageEntry.type as "image/jpeg" | "image/png" | "image/webp",
        };
      }
    } else {
      const body = (await request.json().catch(() => null)) as {
        caption?: string;
        sourceUrl?: string;
      } | null;

      caption = String(body?.caption ?? "").trim();
      rawSourceUrl = String(body?.sourceUrl ?? "").trim();
    }

    if (!caption && !imagePayload) {
      return NextResponse.json(
        {
          error:
            "Masukkan teks resep/nama masakan atau unggah foto masakan terlebih dahulu.",
        },
        { status: 400 },
      );
    }

    const parsedUrl = rawSourceUrl ? normalizeSocialUrl(rawSourceUrl) : null;

    const recipe = await extractRecipeWithGemini({
      caption: caption || undefined,
      sourceUrl: parsedUrl?.normalizedUrl ?? (rawSourceUrl || undefined),
      image: imagePayload,
    });

    return NextResponse.json({
      recipe,
      parsedUrl,
    });
  } catch (error) {
    console.error("Recipe extraction error:", error);
    if (error instanceof GeminiExtractionError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }

    return NextResponse.json(
      {
        error:
          "Gagal membaca resep dari AI. Coba lagi beberapa saat atau gunakan tab Tulis Manual.",
      },
      { status: 500 },
    );
  }
}
