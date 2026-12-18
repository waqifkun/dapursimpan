import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import {
  RecipeDetailView,
  type RecipeDetailData,
} from "@/components/recipe-detail-view";
import { getOptionalUser } from "@/lib/supabase/get-user";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Detail Resep",
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function RecipeDetailContent({
  paramsPromise,
  searchParamsPromise,
}: {
  paramsPromise: PageProps<"/recipe/[id]">["params"];
  searchParamsPromise: PageProps<"/recipe/[id]">["searchParams"];
}) {
  const [{ id }, searchParams, user] = await Promise.all([
    paramsPromise,
    searchParamsPromise,
    getOptionalUser(),
  ]);
  const mergedParam = searchParams.merged;
  const justMergedVariant =
    mergedParam === "1" ||
    (Array.isArray(mergedParam) && mergedParam[0] === "1");

  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/recipe/${id}`)}`);
  }

  if (!UUID_REGEX.test(id)) {
    return (
      <AppShell userEmail={user.email ?? null}>
        <section className="flex flex-col items-start gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <h1 className="text-xl font-bold text-[var(--ink-primary)]">
            Resep tidak ditemukan
          </h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            Tautan resep tidak valid atau sudah dihapus dari koleksimu.
          </p>
          <Link
            href="/"
            className="ds-transition inline-flex min-h-11 items-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
          >
            Kembali ke Koleksi
          </Link>
        </section>
      </AppShell>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recipes")
    .select(
      `
      id,
      title,
      description,
      source_type,
      servings,
      total_time_minutes,
      status,
      thumbnail_url,
      created_at,
      source_posts ( id, canonical_url, platform, thumbnail_url ),
      recipe_ingredients ( id, name, amount, unit, notes, order_index ),
      recipe_steps ( id, step_number, instruction, timer_seconds ),
      recipe_notes ( id, note, created_at, source_posts ( id, canonical_url, platform ) ),
      recipe_tags ( tags ( id, name ) )
    `,
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return (
      <AppShell userEmail={user.email ?? null}>
        <section
          role="alert"
          className="flex flex-col items-start gap-4 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-6"
        >
          <h1 className="text-lg font-semibold text-[var(--danger)]">
            Gagal memuat detail resep
          </h1>
          <p className="text-sm text-[var(--danger)]">
            Terjadi gangguan saat mengambil data dari Supabase. Coba muat ulang
            halaman.
          </p>
          <Link
            href="/"
            className="ds-transition inline-flex min-h-11 items-center rounded-md border border-[var(--danger-border)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--danger)]"
          >
            Kembali ke Koleksi
          </Link>
        </section>
      </AppShell>
    );
  }

  if (!data) {
    return (
      <AppShell userEmail={user.email ?? null}>
        <section className="flex flex-col items-start gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <h1 className="text-xl font-bold text-[var(--ink-primary)]">
            Resep tidak ditemukan
          </h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            Resep ini tidak ada di koleksimu atau sudah dihapus.
          </p>
          <Link
            href="/"
            className="ds-transition inline-flex min-h-11 items-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
          >
            Kembali ke Koleksi
          </Link>
        </section>
      </AppShell>
    );
  }

  const sourcePost = Array.isArray(data.source_posts)
    ? data.source_posts[0] ?? null
    : (data.source_posts as {
        id: string;
        canonical_url: string;
        platform: string;
        thumbnail_url?: string | null;
      } | null);

  const ingredients = (
    (data.recipe_ingredients as RecipeDetailData["ingredients"] | null) ?? []
  ).sort((a, b) => a.order_index - b.order_index);

  const steps = (
    (data.recipe_steps as RecipeDetailData["steps"] | null) ?? []
  ).sort((a, b) => a.step_number - b.step_number);

  const rawNotes =
    (data.recipe_notes as unknown as Array<{
      id: string;
      note: string;
      created_at: string;
      source_posts:
        | { id: string; canonical_url: string; platform: string }
        | Array<{ id: string; canonical_url: string; platform: string }>
        | null;
    }> | null) ?? [];

  const notes: RecipeDetailData["notes"] = rawNotes
    .map((item) => ({
      id: item.id,
      note: item.note,
      created_at: item.created_at,
      source_post: Array.isArray(item.source_posts)
        ? item.source_posts[0] ?? null
        : item.source_posts,
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const rawTagLinks =
    (data.recipe_tags as unknown as Array<{
      tags: { id: string; name: string } | null;
    }> | null) ?? [];

  const tags = rawTagLinks
    .map((link) => link.tags?.name)
    .filter((name): name is string => Boolean(name));

  const formatted: RecipeDetailData = {
    id: data.id,
    title: data.title,
    description: data.description,
    source_type: data.source_type,
    servings: data.servings,
    total_time_minutes: data.total_time_minutes,
    status: data.status,
    thumbnail_url: data.thumbnail_url ?? sourcePost?.thumbnail_url ?? null,
    created_at: data.created_at,
    source_post: sourcePost,
    ingredients,
    steps,
    notes,
    tags,
  };

  return (
    <AppShell userEmail={user.email ?? null}>
      <RecipeDetailView
        recipe={formatted}
        justMergedVariant={justMergedVariant}
      />
    </AppShell>
  );
}

export default function RecipeDetailPage({
  params,
  searchParams,
}: PageProps<"/recipe/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-[var(--ink-secondary)]">
          Memuat detail resep...
        </div>
      }
    >
      <RecipeDetailContent
        paramsPromise={params}
        searchParamsPromise={searchParams}
      />
    </Suspense>
  );
}
