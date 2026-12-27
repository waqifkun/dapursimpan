"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { IconPlus, IconPot, IconSearch } from "@/components/icons";
import { PwaInstallBanner } from "@/components/pwa-install-banner";
import { RecipeCover } from "@/components/recipe-cover";
import {
  formatDurationMinutes,
  formatRecipeStatusLabel,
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
    <div className="flex flex-col gap-6">
      <PwaInstallBanner />

      <section aria-label="Ringkasan dan pencarian koleksi" className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-editorial text-[clamp(1.75rem,4vw,2.5rem)] leading-tight font-semibold tracking-tight text-[var(--ink-primary)]">
              Koleksi Resep
            </h1>
            <p className="tabular-nums mt-1 text-sm text-[var(--ink-secondary)]">
              {loading
                ? "Memeriksa buku resepmu..."
                : recipes.length > 0
                  ? `${recipes.length} resep tersimpan. Ketik judul atau bahan yang ada di kulkas.`
                  : "Mulai simpan resep dari tautan sosmed, caption, atau foto masakan."}
            </p>
          </div>

          <div className="hidden shrink-0 items-center gap-2.5 sm:flex">
            <Link
              href="/masak-apa"
              className="ds-transition inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <IconPot className="h-4 w-4" />
              <span>Masak Apa?</span>
            </Link>
            <Link
              href="/save"
              className="ds-transition inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
            >
              <IconPlus className="h-4 w-4" />
              <span>Simpan Resep</span>
            </Link>
          </div>
        </div>

        <div className="relative flex items-center">
          <label htmlFor="fridge-search" className="sr-only">
            Cari judul atau bahan di kulkas
          </label>
          <IconSearch className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--ink-secondary)]" />
          <input
            id="fridge-search"
            type="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Cari resep atau bahan (ayam, kecap...)"
            className="min-h-12 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] pr-4 pl-10 text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]"
          />
        </div>
      </section>

      <section aria-label="Filter status dan tag" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)]">
          <div className="flex flex-wrap items-center gap-1 sm:gap-5">
            {STATUS_FILTERS.map((item) => {
              const active = statusFilter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(item.value)}
                  className={`ds-transition -mb-px inline-flex min-h-11 items-center border-b-2 px-2 text-sm whitespace-nowrap sm:px-1 ${
                    active
                      ? "border-[var(--accent)] font-semibold text-[var(--ink-primary)]"
                      : "border-transparent font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {hasFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="ds-transition inline-flex min-h-11 items-center px-2 text-xs font-semibold text-[var(--spice)] underline hover:opacity-80"
            >
              Reset filter
            </button>
          ) : null}
        </div>

        {availableTags.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {availableTags.map((tag) => {
              const selected = activeTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setActiveTag(selected ? "" : tag)}
                  className={`ds-transition inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-medium ${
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
          className="grid grid-cols-2 gap-x-4 gap-y-7 sm:gap-x-6 sm:gap-y-8 md:grid-cols-3"
        >
          <p className="sr-only">Memuat koleksi resep...</p>
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <div key={index} className="flex flex-col gap-3">
              <div className="aspect-[4/3] w-full rounded-xl bg-[var(--bg-subtle)]" />
              <div className="h-5 w-4/5 rounded bg-[var(--bg-subtle)]" />
              <div className="h-3.5 w-1/2 rounded bg-[var(--bg-subtle)]" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-5"
        >
          <p className="text-sm font-medium text-[var(--danger)]">{error}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="ds-transition inline-flex min-h-11 items-center rounded-lg border border-[var(--danger-border)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--bg-subtle)]"
          >
            Coba Muat Ulang
          </button>
        </div>
      ) : recipes.length === 0 ? (
        <section className="flex flex-col items-start gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
          <div className="flex flex-col gap-1.5">
            <h2 className="font-editorial text-xl font-semibold text-[var(--ink-primary)]">
              Buku resepmu masih kosong
            </h2>
            <p className="max-w-lg text-sm leading-6 text-[var(--ink-secondary)]">
              Tempel tautan TikTok, Instagram, atau YouTube, salin caption, atau
              unggah foto masakan untuk dirapikan jadi daftar bahan dan langkah.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/save"
              className="ds-transition inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
            >
              <IconPlus className="h-4 w-4" />
              <span>Simpan Resep Pertama</span>
            </Link>
            <Link
              href="/masak-apa"
              className="ds-transition inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <IconPot className="h-4 w-4" />
              <span>Cari Ide dari Isi Kulkas</span>
            </Link>
          </div>
        </section>
      ) : filteredRecipes.length === 0 ? (
        <section className="flex flex-col items-start gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <div className="flex flex-col gap-1">
            <h2 className="font-editorial text-lg font-semibold text-[var(--ink-primary)]">
              Tidak ada resep yang cocok
            </h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              Coba kurangi kata kunci bahan atau ubah filter status untuk
              melihat koleksi lainnya.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={resetFilters}
              className="ds-transition inline-flex min-h-11 items-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
            >
              Tampilkan Semua Resep
            </button>
            <Link
              href="/masak-apa"
              className="ds-transition inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
            >
              <IconPot className="h-4 w-4" />
              <span>Cari Ide dari Isi Kulkas</span>
            </Link>
          </div>
        </section>
      ) : (
        <section
          aria-label="Daftar resep"
          className="grid grid-cols-2 gap-x-4 gap-y-7 sm:gap-x-6 sm:gap-y-9 md:grid-cols-3"
        >
          {filteredRecipes.map((recipe, index) => {
            const cornerLabel =
              recipe.source_type === "ai_reconstructed"
                ? { text: "Estimasi AI", tone: "bg-[var(--ai-bg)] text-[var(--ai-ink)]" }
                : recipe.status === "favorite"
                  ? { text: "Favorit", tone: "bg-[var(--bg-surface)] text-[var(--spice)]" }
                  : null;

            return (
              <article key={recipe.id} className="group flex flex-col">
                <Link
                  href={`/recipe/${recipe.id}`}
                  className="flex flex-1 flex-col rounded-xl focus-visible:outline-offset-4"
                >
                  <div className="relative overflow-hidden rounded-xl border border-[var(--border-hairline)]">
                    <RecipeCover
                      title={recipe.title}
                      thumbnailUrl={recipe.thumbnail_url}
                      platformLabel={recipe.source_post?.platform ?? null}
                      aspectClass="aspect-[4/3]"
                      priority={index < 2}
                      interactive
                    />
                    {cornerLabel ? (
                      <span
                        className={`absolute top-2.5 left-2.5 rounded-md px-2 py-0.5 text-[11px] font-semibold shadow-xs ${cornerLabel.tone}`}
                      >
                        {cornerLabel.text}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-1 flex-col gap-1.5 pt-3">
                    <h2 className="font-editorial ds-transition line-clamp-2 text-base leading-snug font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent-text)] sm:text-[1.125rem]">
                      {recipe.title}
                    </h2>

                    <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
                      {formatDurationMinutes(recipe.total_time_minutes)} ·{" "}
                      {recipe.servings} porsi · {recipe.ingredient_count} bahan
                    </p>

                    {recipe.status === "cooked" || recipe.note_count > 0 ? (
                      <p className="tabular-nums text-xs font-medium text-[var(--accent-text)]">
                        {recipe.status === "cooked"
                          ? formatRecipeStatusLabel(recipe.status)
                          : ""}
                        {recipe.status === "cooked" && recipe.note_count > 0
                          ? " · "
                          : ""}
                        {recipe.note_count > 0
                          ? `${recipe.note_count} catatan`
                          : ""}
                      </p>
                    ) : null}
                  </div>
                </Link>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
