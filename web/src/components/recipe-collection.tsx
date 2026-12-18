"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  IconClock,
  IconPlus,
  IconSearch,
  IconUsers,
} from "@/components/icons";
import { PwaInstallBanner } from "@/components/pwa-install-banner";
import { RecipeCover } from "@/components/recipe-cover";
import {
  formatDurationMinutes,
  formatRecipeStatusLabel,
  formatSourceTypeLabel,
} from "@/lib/recipes/format";
import type { RecipeStatus, SourceType } from "@/types/database";

export interface RecipeListItem {
  id: string;
  title: string;
  description: string | null;
  source_type: SourceType;
  servings: number;
  total_time_minutes: number | null;
  status: RecipeStatus;
  thumbnail_url: string | null;
  created_at: string;
  source_post: {
    id: string;
    canonical_url: string;
    platform: string;
  } | null;
  ingredient_count: number;
  ingredient_names: string[];
  tags: string[];
  note_count: number;
}

const STATUS_FILTERS: Array<{ value: "all" | RecipeStatus; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "saved", label: "Belum Dicoba" },
  { value: "cooked", label: "Sudah Masak" },
  { value: "favorite", label: "Favorit" },
];

export function RecipeCollection() {
  const [recipes, setRecipes] = useState<RecipeListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | RecipeStatus>("all");
  const [activeTag, setActiveTag] = useState<string>("");

  const loadRecipes = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch("/api/recipes", {
      cache: "no-store",
      signal,
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      throw new Error(body?.error || "Gagal mengambil koleksi resep.");
    }

    const data = (await response.json()) as { recipes: RecipeListItem[] };
    return data.recipes ?? [];
  }, []);

  const handleRetry = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await loadRecipes();
      setRecipes(items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memuat daftar resep.",
      );
    } finally {
      setLoading(false);
    }
  }, [loadRecipes]);

  useEffect(() => {
    const controller = new AbortController();
    loadRecipes(controller.signal)
      .then((items) => {
        setRecipes(items);
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat memuat daftar resep.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [loadRecipes]);

  const availableTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const recipe of recipes) {
      for (const tag of recipe.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([tag]) => tag);
  }, [recipes]);

  const filteredRecipes = useMemo(() => {
    const terms = searchText
      .toLowerCase()
      .split(/[,;\s]+/)
      .map((term) => term.trim())
      .filter((term) => term.length > 0);

    return recipes.filter((recipe) => {
      if (statusFilter !== "all" && recipe.status !== statusFilter) {
        return false;
      }

      if (activeTag && !recipe.tags.includes(activeTag)) {
        return false;
      }

      if (terms.length === 0) return true;

      const haystack = [
        recipe.title.toLowerCase(),
        (recipe.description ?? "").toLowerCase(),
        ...recipe.ingredient_names,
        ...recipe.tags,
      ].join(" ");

      return terms.every((term) => haystack.includes(term));
    });
  }, [recipes, searchText, statusFilter, activeTag]);

  const hasFilters =
    searchText.trim().length > 0 ||
    statusFilter !== "all" ||
    activeTag.length > 0;

  function resetFilters() {
    setSearchText("");
    setStatusFilter("all");
    setActiveTag("");
  }

  return (
    <div className="flex flex-col gap-5">
      <section
        aria-label="Pencarian bahan kulkas"
        className="-mx-4 -mt-6 bg-[var(--header-band)] px-4 pt-2 pb-10 text-[var(--header-band-ink)] sm:-mx-6 sm:px-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[clamp(1.4rem,3vw,1.9rem)] font-bold tracking-tight text-[var(--header-band-ink)]">
              Koleksi Resep
            </h1>
            <p className="mt-0.5 text-sm text-[var(--header-band-muted)]">
              {loading
                ? "Memeriksa daftar resep tersimpan..."
                : recipes.length > 0
                  ? `${recipes.length} resep tersimpan. Cari judul atau bahan yang ada di kulkas.`
                  : "Simpan resep dari tautan sosmed, caption, atau foto masakan."}
            </p>
          </div>

          <Link
            href="/save"
            className="ds-transition hidden min-h-11 shrink-0 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-[#144928] hover:bg-[#E6F4EA] sm:inline-flex"
          >
            <IconPlus className="h-4 w-4" />
            <span>Simpan Resep</span>
          </Link>
        </div>

        <div className="mt-4 flex flex-col gap-1.5">
          <label
            htmlFor="fridge-search"
            className="sr-only"
          >
            Cari judul atau bahan di kulkas
          </label>
          <div className="relative flex items-center">
            <IconSearch className="pointer-events-none absolute left-4 h-4 w-4 text-[var(--ink-secondary)]" />
            <input
              id="fridge-search"
              type="search"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Cari resep atau bahan kulkas (misal: ayam, kecap)"
              className="min-h-12 w-full rounded-xl border border-transparent bg-[var(--bg-surface)] pr-4 pl-11 text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)] shadow-sm"
            />
          </div>
        </div>
      </section>

      <div className="-mx-4 -mt-9 rounded-t-[28px] bg-[var(--bg-canvas)] px-4 pt-6 sm:-mx-6 sm:px-6">
        <PwaInstallBanner />

        <section
          aria-label="Filter status dan tag"
          className="flex flex-col gap-3 pb-5"
        >
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_FILTERS.map((item) => {
              const active = statusFilter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(item.value)}
                  className={`ds-transition inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent)] font-semibold text-[var(--accent-ink)]"
                      : "border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            {hasFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="ds-transition inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-[var(--accent-text)] underline hover:opacity-80"
              >
                Reset
              </button>
            ) : null}
          </div>

          {availableTags.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">
                Tag:
              </span>
              {availableTags.map((tag) => {
                const selected = activeTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setActiveTag(selected ? "" : tag)}
                    className={`ds-transition inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-medium ${
                      selected
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-soft-ink)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-control)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    #{tag}
                  </button>
                );
              })}
            </div>
          ) : null}
        </section>

        {loading ? (
          <div
            role="status"
            aria-live="polite"
            className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3"
          >
            <p className="sr-only">Memuat koleksi resep...</p>
            {[0, 1, 2, 3].map((index) => (
              <div
                key={index}
                className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
              >
                <div className="aspect-[4/3] w-full bg-[var(--bg-subtle)]" />
                <div className="p-3.5">
                  <div className="h-4 w-4/5 rounded bg-[var(--bg-subtle)]" />
                  <div className="mt-2.5 h-3 w-1/2 rounded bg-[var(--bg-subtle)]" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col items-start gap-3 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-5"
          >
            <p className="text-sm font-medium text-[var(--danger)]">{error}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="ds-transition inline-flex min-h-11 items-center rounded-full border border-[var(--danger-border)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--bg-subtle)]"
            >
              Coba Muat Ulang
            </button>
          </div>
        ) : recipes.length === 0 ? (
          <section className="flex flex-col items-start gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
            <div className="flex flex-col gap-1.5">
              <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
                Koleksi resepmu masih kosong
              </h2>
              <p className="max-w-lg text-sm leading-6 text-[var(--ink-secondary)]">
                Tempel tautan TikTok/Instagram/YouTube, caption resep, atau
                unggah screenshot video masak untuk dirapikan jadi daftar bahan
                dan langkah.
              </p>
            </div>
            <Link
              href="/save"
              className="ds-transition inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
            >
              <IconPlus className="h-4 w-4" />
              <span>Simpan Resep Pertama</span>
            </Link>
          </section>
        ) : filteredRecipes.length === 0 ? (
          <section className="flex flex-col items-start gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                Tidak ada resep yang cocok
              </h2>
              <p className="text-sm text-[var(--ink-secondary)]">
                Coba kurangi kata kunci bahan atau ubah filter status untuk
                melihat koleksi lainnya.
              </p>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="ds-transition inline-flex min-h-11 items-center rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
            >
              Tampilkan Semua Resep
            </button>
          </section>
        ) : (
          <section
            aria-label="Daftar resep"
            className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3"
          >
            {filteredRecipes.map((recipe, index) => (
              <article
                key={recipe.id}
                className="ds-transition flex flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-control)]"
              >
                <Link
                  href={`/recipe/${recipe.id}`}
                  aria-label={`Buka resep ${recipe.title}`}
                  className="block"
                >
                  <RecipeCover
                    title={recipe.title}
                    thumbnailUrl={recipe.thumbnail_url}
                    platformLabel={recipe.source_post?.platform ?? null}
                    aspectClass="aspect-[4/3]"
                    priority={index < 2}
                  />
                </Link>

                <div className="flex flex-1 flex-col justify-between gap-3 p-3 sm:p-4">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span
                        className={`inline-flex items-center rounded-md px-1.5 py-0.5 font-semibold ${
                          recipe.source_type === "ai_reconstructed"
                            ? "bg-[var(--ai-bg)] text-[var(--ai-ink)]"
                            : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
                        }`}
                      >
                        {formatSourceTypeLabel(recipe.source_type)}
                      </span>
                      <span className="font-medium text-[var(--ink-secondary)]">
                        {formatRecipeStatusLabel(recipe.status)}
                      </span>
                    </div>

                    <h2 className="line-clamp-2 text-sm leading-snug font-bold text-[var(--ink-primary)] sm:text-base">
                      <Link
                        href={`/recipe/${recipe.id}`}
                        className="hover:text-[var(--accent-text)] hover:underline"
                      >
                        {recipe.title}
                      </Link>
                    </h2>
                  </div>

                  <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-2.5">
                    <div className="tabular-nums flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--ink-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <IconClock className="h-3.5 w-3.5 shrink-0" />
                        <span>{formatDurationMinutes(recipe.total_time_minutes)}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <IconUsers className="h-3.5 w-3.5 shrink-0" />
                        <span>{recipe.servings}p</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
                      <span className="tabular-nums truncate">
                        {recipe.ingredient_count} bahan
                        {recipe.note_count > 0
                          ? ` · ${recipe.note_count} catatan/varian`
                          : ""}
                      </span>
                      <Link
                        href={`/recipe/${recipe.id}`}
                        aria-label={`Lihat ${recipe.title}`}
                        className="ds-transition inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-soft-ink)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)]"
                      >
                        Buka
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
