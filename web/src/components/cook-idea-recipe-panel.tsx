"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CookingMode } from "@/components/cooking-mode";
import {
  IconArrowLeft,
  IconCheck,
  IconClock,
  IconPlay,
  IconUsers,
} from "@/components/icons";
import type { AiCookIdea } from "@/lib/cook-ideas/options";
import {
  formatDurationMinutes,
  formatScaledAmount,
  formatTimerClock,
} from "@/lib/recipes/format";
import type { ExtractedRecipe } from "@/types/database";

interface CookIdeaRecipePanelProps {
  recipe: ExtractedRecipe;
  idea: AiCookIdea;
  savedRecipeId: string | null;
  onSaved: (id: string) => void;
  onBackToIdeas: () => void;
}

export function CookIdeaRecipePanel({
  recipe,
  idea,
  savedRecipeId,
  onSaved,
  onBackToIdeas,
}: CookIdeaRecipePanelProps) {
  const router = useRouter();
  const baseServings = recipe.servings > 0 ? recipe.servings : 2;
  const [targetServings, setTargetServings] = useState(baseServings);
  const [checkedKeys, setCheckedKeys] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [markingCooked, setMarkingCooked] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [cookingModeOpen, setCookingModeOpen] = useState(false);

  async function saveRecipe(status: "saved" | "cooked"): Promise<string | null> {
    const response = await fetch("/api/recipes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...recipe,
        source_type: "ai_reconstructed",
        status,
      }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      throw new Error(body?.error || "Gagal menyimpan resep ke koleksi.");
    }

    const data = (await response.json()) as { id?: string };
    if (!data.id) {
      throw new Error("ID resep tidak ditemukan setelah disimpan.");
    }
    onSaved(data.id);
    return data.id;
  }

  async function handleSaveClick() {
    if (savedRecipeId || saving) return;
    setSaving(true);
    setActionError(null);
    try {
      await saveRecipe("saved");
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menyimpan resep.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleCompleteCooked() {
    setMarkingCooked(true);
    setActionError(null);
    try {
      if (savedRecipeId) {
        const response = await fetch(`/api/recipes/${savedRecipeId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "cooked" }),
        });
        if (!response.ok) {
          throw new Error("Gagal memperbarui status masak.");
        }
        setCookingModeOpen(false);
        router.push(`/recipe/${savedRecipeId}`);
        return;
      }

      const newId = await saveRecipe("cooked");
      setCookingModeOpen(false);
      if (newId) {
        router.push(`/recipe/${newId}`);
      }
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Gagal menandai resep sudah dimasak.",
      );
    } finally {
      setMarkingCooked(false);
    }
  }

  const cookingIngredients = recipe.ingredients.map((item, index) => ({
    id: `ing-${index}`,
    name: item.name,
    amount: item.amount,
    unit: item.unit,
    notes: item.notes,
  }));

  const cookingSteps = recipe.steps.map((step) => ({
    id: `step-${step.step_number}`,
    step_number: step.step_number,
    instruction: step.instruction,
    timer_seconds: step.timer_seconds,
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToIdeas}
          className="ds-transition inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
        >
          <IconArrowLeft className="h-4 w-4" />
          <span>Kembali ke 3 Ide</span>
        </button>

        <span className="rounded-md bg-[var(--ai-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--ai-ink)]">
          Estimasi AI
        </span>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-sm font-medium text-[var(--danger)]"
        >
          {actionError}
        </div>
      ) : null}

      <article className="flex flex-col gap-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-7">
        <header className="flex flex-col gap-3 border-b border-[var(--border-hairline)] pb-5">
          <p className="text-xs font-semibold tracking-wide text-[var(--spice)] uppercase">
            {idea.cuisine_label} · {idea.style_label} · {idea.difficulty}
          </p>

          <h2 className="font-editorial text-[clamp(1.6rem,3.6vw,2.25rem)] leading-tight font-semibold tracking-tight text-[var(--ink-primary)]">
            {recipe.title}
          </h2>

          {recipe.description ? (
            <p className="max-w-2xl text-sm leading-6 text-[var(--ink-secondary)]">
              {recipe.description}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-sm text-[var(--ink-secondary)]">
            <span className="tabular-nums inline-flex items-center gap-1.5">
              <IconClock className="h-4 w-4 text-[var(--spice)]" />
              <span>{formatDurationMinutes(recipe.total_time_minutes)}</span>
            </span>

            <span className="inline-flex items-center gap-2">
              <IconUsers className="h-4 w-4 text-[var(--spice)]" />
              <span className="sr-only">Atur jumlah porsi</span>
              <button
                type="button"
                aria-label="Kurangi porsi"
                disabled={targetServings <= 1}
                onClick={() => setTargetServings((n) => Math.max(1, n - 1))}
                className="ds-transition inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] text-base font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
              >
                -
              </button>
              <span className="tabular-nums min-w-[4.5rem] text-center font-semibold text-[var(--ink-primary)]">
                {targetServings} porsi
              </span>
              <button
                type="button"
                aria-label="Tambah porsi"
                disabled={targetServings >= 12}
                onClick={() => setTargetServings((n) => Math.min(12, n + 1))}
                className="ds-transition inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] text-base font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
              >
                +
              </button>
            </span>
          </div>

          {idea.equipment_used.length > 0 ? (
            <p className="text-xs text-[var(--ink-secondary)]">
              Alat masak: {idea.equipment_used.join(", ")}
            </p>
          ) : null}

          {recipe.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {recipe.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-secondary)]"
                >
                  #{tag}
                </span>
              ))}
            </div>
          ) : null}

          <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              onClick={() => setCookingModeOpen(true)}
              className="ds-transition inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] sm:w-auto"
            >
              <IconPlay className="h-4 w-4" />
              <span>Mulai Masak Sekarang</span>
            </button>

            {savedRecipeId ? (
              <Link
                href={`/recipe/${savedRecipeId}`}
                className="ds-transition inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-5 text-sm font-semibold text-[var(--accent-soft-ink)] hover:opacity-90 sm:w-auto"
              >
                <IconCheck className="h-4 w-4" />
                <span>Tersimpan · Buka di Koleksi</span>
              </Link>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveClick}
                className="ds-transition inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-60 sm:w-auto"
              >
                <span>{saving ? "Menyimpan..." : "Simpan ke Koleksi"}</span>
              </button>
            )}
          </div>
        </header>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-[0.85fr_1.15fr]">
          <section aria-labelledby="cook-idea-ingredients-heading">
            <h3
              id="cook-idea-ingredients-heading"
              className="font-editorial text-xl font-semibold text-[var(--ink-primary)]"
            >
              Daftar Bahan
            </h3>
            <p className="tabular-nums mt-1 text-xs text-[var(--ink-secondary)]">
              Takaran disesuaikan untuk {targetServings} porsi. Centang saat
              sudah disiapkan.
            </p>

            <ul className="mt-4 divide-y divide-[var(--border-hairline)] border-t border-b border-[var(--border-hairline)]">
              {recipe.ingredients.map((item, index) => {
                const key = `ing-${index}`;
                const checked = Boolean(checkedKeys[key]);
                const qty = formatScaledAmount(
                  item.amount,
                  baseServings,
                  targetServings,
                );
                const unitText =
                  item.amount !== null && item.unit ? ` ${item.unit}` : "";

                return (
                  <li key={key}>
                    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-sm">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setCheckedKeys((prev) => ({
                            ...prev,
                            [key]: !prev[key],
                          }))
                        }
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                      />
                      <span
                        className={`flex-1 leading-6 ${
                          checked
                            ? "text-[var(--ink-secondary)] line-through"
                            : "text-[var(--ink-primary)]"
                        }`}
                      >
                        <strong className="tabular-nums font-semibold">
                          {qty}
                          {unitText}
                        </strong>{" "}
                        {item.name}
                        {item.notes ? (
                          <span className="text-[var(--ink-secondary)]">
                            {" "}
                            ({item.notes})
                          </span>
                        ) : null}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-labelledby="cook-idea-steps-heading">
            <h3
              id="cook-idea-steps-heading"
              className="font-editorial text-xl font-semibold text-[var(--ink-primary)]"
            >
              Langkah Memasak
            </h3>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Disesuaikan dengan alat masak yang kamu pilih.
            </p>

            <ol className="mt-4 divide-y divide-[var(--border-hairline)] border-t border-b border-[var(--border-hairline)]">
              {recipe.steps.map((step) => (
                <li
                  key={step.step_number}
                  className="flex items-start gap-4 py-4"
                >
                  <span className="font-editorial tabular-nums shrink-0 text-2xl leading-none font-medium italic text-[var(--spice)]">
                    {String(step.step_number).padStart(2, "0")}
                  </span>
                  <div className="flex-1">
                    <p className="text-sm leading-6 text-[var(--ink-primary)]">
                      {step.instruction}
                    </p>
                    {step.timer_seconds ? (
                      <span className="tabular-nums mt-2 inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-secondary)]">
                        <IconClock className="h-3.5 w-3.5 text-[var(--spice)]" />
                        <span>Timer {formatTimerClock(step.timer_seconds)}</span>
                      </span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </article>

      {cookingModeOpen ? (
        <CookingMode
          title={recipe.title}
          baseServings={baseServings}
          targetServings={targetServings}
          ingredients={cookingIngredients}
          steps={cookingSteps}
          markingCooked={markingCooked}
          onClose={() => setCookingModeOpen(false)}
          onCompleteCooked={handleCompleteCooked}
        />
      ) : null}
    </div>
  );
}
