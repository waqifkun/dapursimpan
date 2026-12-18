import type { Platform } from "@/types/database";

const URL_PATTERN = /https?:\/\/[^\s<>"{}|\\^`[\]]+/i;
const TRAILING_PUNCTUATION = /[).,;:!?]+$/;

const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "igsh",
  "igshid",
  "is_from_webapp",
  "sender_device",
  "sender_web_id",
  "share_app_id",
  "share_link_id",
  "si",
  "_r",
  "_t",
]);

export interface ParsedSharedUrl {
  rawUrl: string;
  normalizedUrl: string;
  platform: Platform;
  isShortLink: boolean;
}

export function detectPlatform(hostname: string): Platform {
  const host = hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");

  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    return "tiktok";
  }

  if (host === "instagram.com" || host.endsWith(".instagram.com") || host === "instagr.am") {
    return "instagram";
  }

  if (host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtu.be") {
    return "youtube";
  }

  return "manual";
}

export function isShortSocialUrl(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  return (
    host === "vt.tiktok.com" ||
    host === "vm.tiktok.com" ||
    host === "youtu.be" ||
    host === "instagr.am" ||
    (host.endsWith("instagram.com") && url.pathname.startsWith("/share/"))
  );
}

export function normalizeSocialUrl(raw: string): ParsedSharedUrl | null {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  const platform = detectPlatform(parsed.hostname);
  const isShortLink = isShortSocialUrl(parsed);

  const cleaned = new URL(parsed.toString());
  cleaned.hash = "";

  for (const key of [...cleaned.searchParams.keys()]) {
    if (key.toLowerCase().startsWith("utm_") || TRACKING_PARAMS.has(key)) {
      cleaned.searchParams.delete(key);
    }
  }

  if (cleaned.pathname.length > 1 && cleaned.pathname.endsWith("/")) {
    cleaned.pathname = cleaned.pathname.slice(0, -1);
  }

  return {
    rawUrl: raw,
    normalizedUrl: cleaned.toString(),
    platform,
    isShortLink,
  };
}

/**
 * Extracts the first HTTP(S) URL from Android Web Share Target parameters.
 * TikTok and Instagram frequently send a caption plus URL inside `text` instead of `url`.
 */
export function extractSharedUrl(input: {
  url?: string;
  text?: string;
  title?: string;
}): ParsedSharedUrl | null {
  const candidates = [input.url, input.text, input.title].filter(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );

  for (const candidate of candidates) {
    const match = candidate.match(URL_PATTERN);
    if (!match) continue;

    const trimmed = match[0].replace(TRAILING_PUNCTUATION, "");
    const normalized = normalizeSocialUrl(trimmed);
    if (normalized) return normalized;
  }

  return null;
}
