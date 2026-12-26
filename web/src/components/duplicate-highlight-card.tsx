"use client";

import Link from "next/link";
import { useState } from "react";
import { IconClock, IconUsers } from "@/components/icons";
import {
  formatDurationMinutes,
  formatIndonesianDate,
  formatRecipeStatusLabel,
  formatSimilarityPercent,
  formatSourceTypeLabel,
} from "@/lib/recipes/format";
import type { RecipeStatus, SourceType } from "@/types/database";

export interface DuplicateMatchItem {
  id: string;
  title: string;
  status: RecipeStatus;
  source_type: SourceType;
  servings: number;
  total_time_minutes: number | null;
  created_at: string;
  similarity: number;
  matchType: "exact_url" | "semantic";
  diffSummary: string;
  ingredient_names: string[];
}

export interface SecondaryDuplicateMatch {
  id: string;
  title: string;
  status: RecipeStatus;
  created_at: string;
  similarity: number;
}

interface DuplicateHighlightCardProps {
  match: DuplicateMatchItem;
  otherMatches: SecondaryDuplicateMatch[];
  incomingTitle: string;
  hasSourceUrl: boolean;
  merging: boolean;
  mergeError: string | null;
  onMergeVariant: (noteText: string) => void;
  onKeepSeparate: () => void;
}

export function DuplicateHighlightCard({
  match,
  otherMatches,
  incomingTitle,
  hasSourceUrl,
  merging,
  mergeError,
  onMergeVariant,
  onKeepSeparate,
}: DuplicateHighlightCardProps) {
  const defaultNote =
    match.matchType === "exact_url"
      ? `Referensi ulang: ${incomingTitle.trim() || match.title}`
      : `Varian (${incomingTitle.trim() || "baru"}): ${match.diffSummary}`;

  const [variantNote, setVariantNote] = useState(defaultNote);
  const [mergeEditorOpen, setMergeEditorOpen] = useState(false);

  const savedDate = formatIndonesianDate(match.created_at);

  return (
    <section
      aria-labelledby="duplicate-alert-heading"
      role="region"
      className="flex flex-col gap-4 rounded-xl border border-[var(--border-hairline)] border-l-4 border-l-[var(--spice)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
        <div className="flex flex-col gap-0.5">
          <h2
            id="duplicate-alert-heading"
            className="font-editorial text-xl font-semibold text-[var(--ink-primary)]"
          >
            Resep mirip sudah ada di koleksimu
          </h2>
          <p className="text-xs leading-5 text-[var(--ink-secondary)]">
            {match.matchType === "exact_url"
              ? "Tautan postingan yang sama persis pernah disimpan sebelumnya."
              : "Sistem menemukan kemiripan judul dan bahan utama di buku resepmu."}
          </p>
        </div>

        <span className="tabular-nums inline-flex items-center rounded-md bg-[var(--ai-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--ai-ink)]">
          {match.matchType === "exact_url"
            ? "Tautan sama persis"
            : formatSimilarityPercent(match.similarity)}
        </span>
      </div>

      <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 font-semibold text-[var(--ink-secondary)]">
            {formatSourceTypeLabel(match.source_type)}
          </span>
          <span className="text-[var(--ink-secondary)]">
            {formatRecipeStatusLabel(match.status)}
            {savedDate ? ` · Disimpan ${savedDate}` : ""}
          </span>
        </div>

        <p className="font-editorial mt-2 text-xl font-semibold text-[var(--ink-primary)]">
          <Link
            href={`/recipe/${match.id}`}
            className="hover:text-[var(--accent-text)] hover:underline"
          >
            {match.title}
          </Link>
        </p>

        <div className="tabular-nums mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <IconClock className="h-3.5 w-3.5" />
            {formatDurationMinutes(match.total_time_minutes)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <IconUsers className="h-3.5 w-3.5" />
            {match.servings} porsi
          </span>
          <span>Path: /recipe/{match.id.slice(0, 8)}</span>
        </div>

        <div className="mt-3 border-t border-[var(--border-hairline)] pt-3">
          <p className="text-xs font-semibold text-[var(--ink-secondary)]">
            Perbedaan dengan resep baru
          </p>
          <p className="mt-1 text-sm leading-6 text-[var(--ink-primary)]">
            {match.diffSummary}
          </p>
        </div>
      </div>

      {mergeEditorOpen ? (
        <div className="flex flex-col gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="variant-merge-note"
              className="text-sm font-medium text-[var(--ink-primary)]"
            >
              Catatan varian yang akan ditambahkan ke resep lama
            </label>
            <textarea
              id="variant-merge-note"
              rows={3}
              value={variantNote}
              onChange={(event) => setVariantNote(event.target.value)}
              className="w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] p-3 text-sm leading-6 text-[var(--ink-primary)]"
            />
            {hasSourceUrl ? (
              <p className="text-xs text-[var(--ink-secondary)]">
                Tautan postingan baru akan ikut tertaut di catatan varian ini.
              </p>
            ) : null}
          </div>

          {mergeError ? (
            <div
              role="alert"
              className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]"
            >
              {mergeError}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={merging || !variantNote.trim()}
              onClick={() => onMergeVariant(variantNote.trim())}
              className="ds-transition inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {merging ? "Menggabungkan..." : "Simpan ke Resep Lama"}
            </button>
            <button
              type="button"
              disabled={merging}
              onClick={() => setMergeEditorOpen(false)}
              className="ds-transition inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
            >
              Batal
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
          <Link
            href={`/recipe/${match.id}`}
            className="ds-transition inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
          >
            Buka Resep Lama
          </Link>

          <button
            type="button"
            onClick={() => setMergeEditorOpen(true)}
            className="ds-transition inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            Gabung Jadi Varian
          </button>

          <button
            type="button"
            onClick={onKeepSeparate}
            className="ds-transition inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
          >
            Tetap Simpan Terpisah
          </button>
        </div>
      )}

      {otherMatches.length > 0 ? (
        <div className="border-t border-[var(--border-hairline)] pt-3">
          <p className="text-xs font-medium text-[var(--ink-secondary)]">
            Resep lain yang juga mirip:
          </p>
          <ul className="mt-1.5 flex flex-col gap-1 text-sm">
            {otherMatches.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <Link
                  href={`/recipe/${item.id}`}
                  className="font-medium text-[var(--accent-text)] underline hover:opacity-80"
                >
                  {item.title}
                </Link>
                <span className="tabular-nums text-xs text-[var(--ink-secondary)]">
                  {formatSimilarityPercent(item.similarity)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
