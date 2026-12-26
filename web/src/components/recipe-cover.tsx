"use client";

import { useState } from "react";

interface RecipeCoverProps {
  title: string;
  thumbnailUrl: string | null;
  platformLabel?: string | null;
  aspectClass?: string;
  priority?: boolean;
  interactive?: boolean;
}

const COVER_TONES = [
  "bg-[#EFE7D8] text-[#352C22] dark:bg-[#27221B] dark:text-[#EAE0D0]",
  "bg-[#E4EDE4] text-[#1D3B28] dark:bg-[#1B2820] dark:text-[#D5E8D9]",
  "bg-[#F3E4D7] text-[#4E2816] dark:bg-[#2E2018] dark:text-[#F0D9C8]",
  "bg-[#ECEAD9] text-[#37341F] dark:bg-[#26251C] dark:text-[#E5E1CA]",
  "bg-[#EAE4DC] text-[#332B24] dark:bg-[#25221E] dark:text-[#E2DBD1]",
  "bg-[#E3EAE5] text-[#1F352B] dark:bg-[#1B2521] dark:text-[#D3E3DB]",
] as const;

function pickToneIndex(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % COVER_TONES.length;
}

export function RecipeCover({
  title,
  thumbnailUrl,
  platformLabel,
  aspectClass = "aspect-[4/3]",
  priority = false,
  interactive = false,
}: RecipeCoverProps) {
  const [imageBroken, setImageBroken] = useState(false);

  const showImage = Boolean(thumbnailUrl && !imageBroken);
  const toneClass = COVER_TONES[pickToneIndex(title || "DapurSimpan")];
  const shortTitle = title.trim() || "Catatan Resep";

  return (
    <div
      className={`relative w-full overflow-hidden ${showImage ? "bg-[var(--bg-subtle)]" : toneClass} ${aspectClass}`}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={thumbnailUrl!}
          alt={`Foto ${title}`}
          width={640}
          height={480}
          referrerPolicy="no-referrer"
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          onError={() => setImageBroken(true)}
          className={`h-full w-full object-cover ${interactive ? "ds-cover-zoom group-hover:scale-[1.03]" : ""}`}
        />
      ) : (
        <div className="relative flex h-full w-full flex-col justify-end gap-2 p-4 sm:p-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-2.5 rounded-lg border border-current opacity-15"
          />
          <p
            aria-hidden="true"
            className="font-editorial relative line-clamp-2 text-base leading-snug font-medium italic sm:text-lg"
          >
            {shortTitle}
          </p>
          <div className="relative flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-px w-5 shrink-0 bg-current opacity-35"
            />
            <span className="truncate text-[11px] font-medium tracking-wide opacity-80">
              {platformLabel ? `Dari ${platformLabel}` : "Catatan Dapur"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
