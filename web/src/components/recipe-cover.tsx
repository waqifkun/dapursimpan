"use client";

import { useState } from "react";

interface RecipeCoverProps {
  title: string;
  thumbnailUrl: string | null;
  platformLabel?: string | null;
  aspectClass?: string;
  priority?: boolean;
}

export function RecipeCover({
  title,
  thumbnailUrl,
  platformLabel,
  aspectClass = "aspect-[4/3]",
  priority = false,
}: RecipeCoverProps) {
  const [imageBroken, setImageBroken] = useState(false);

  const initials = title
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");

  const showImage = Boolean(thumbnailUrl && !imageBroken);

  return (
    <div
      className={`relative w-full overflow-hidden bg-[var(--accent-soft)] ${aspectClass}`}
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
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-3 text-center">
          <span
            aria-hidden="true"
            className="text-2xl font-bold tracking-tight text-[var(--accent-soft-ink)] sm:text-3xl"
          >
            {initials || "DS"}
          </span>
          {platformLabel ? (
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--accent-soft-ink)]">
              {platformLabel}
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}
