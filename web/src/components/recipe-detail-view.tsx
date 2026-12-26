"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CookingMode } from "@/components/cooking-mode";
import {
  IconArrowLeft,
  IconCheck,
  IconClock,
  IconExternalLink,
  IconPlay,
  IconTrash,
  IconUsers,
} from "@/components/icons";
import { RecipeCover } from "@/components/recipe-cover";
import {
  formatDurationMinutes,
  formatIndonesianDate,
  formatRecipeStatusLabel,
  formatScaledAmount,
  formatSourceTypeLabel,
  formatTimerClock,
} from "@/lib/recipes/format";
import type { RecipeStatus, SourceType } from "@/types/database";

export interface RecipeDetailData {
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
  ingredients: Array<{
    id: string;
    name: string;
    amount: number | null;
    unit: string | null;
    notes: string | null;
    order_index: number;
  }>;
  steps: Array<{
    id: string;
    step_number: number;
    instruction: string;
    timer_seconds: number | null;
  }>;
  notes: Array<{
    id: string;
    note: string;
    created_at: string;
    source_post: {
      id: string;
      canonical_url: string;
      platform: string;
    } | null;
  }>;
  tags: string[];
}

function StepCountdownTimer({ seconds }: { seconds: number }) {
  const [remaining, setRemaining] = useState(seconds);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const intervalId = window.setInterval(() => {
      setRemaining((current) => {
        if (current <= 1) {
          setRunning(false);
          return 0;
        }
        return current - 1;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [running]);

  const finished = remaining === 0;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <span
        aria-live="polite"
        className={`tabular-nums inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
          finished
            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-soft-ink)]"
            : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)]"
        }`}
      >
        <IconClock className="h-3.5 w-3.5 text-[var(--spice)]" />
        <span>{finished ? "Timer selesai" : formatTimerClock(remaining)}</span>
      </span>

      <button
        type="button"
        onClick={() => {
          if (finished) {
            setRemaining(seconds);
            setRunning(true);
          } else {
            setRunning((prev) => !prev);
          }
        }}
        className="ds-transition inline-flex min-h-11 items-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
      >
        {running ? "Jeda" : finished ? "Ulangi" : "Mulai Timer"}
      </button>

      {remaining !== seconds ? (
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setRemaining(seconds);
          }}
          className="ds-transition inline-flex min-h-11 items-center px-2 text-xs font-medium text-[var(--ink-secondary)] underline hover:text-[var(--ink-primary)]"
        >
          Reset
        </button>
      ) : null}
    </div>
  );
}

const STATUS_OPTIONS: RecipeStatus[] = ["saved", "cooked", "favorite"];

export function RecipeDetailView({
  recipe,
  justMergedVariant = false,
}: {
  recipe: RecipeDetailData;
  justMergedVariant?: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<RecipeStatus>(recipe.status);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [targetServings, setTargetServings] = useState(recipe.servings || 2);
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState(recipe.notes);
  const [noteInput, setNoteInput] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [cookingModeOpen, setCookingModeOpen] = useState(false);
  const cookingTriggerRef = useRef<HTMLButtonElement>(null);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!deleteDialogOpen) return;
    cancelDeleteRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDeleteDialogOpen(false);
        deleteTriggerRef.current?.focus();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteDialogOpen]);

  async function handleStatusChange(nextStatus: RecipeStatus) {
    if (nextStatus === status || statusUpdating) return;
    const previous = status;
    setStatus(nextStatus);
    setStatusUpdating(true);
    setActionError(null);

    try {
      const response = await fetch(`/api/recipes/${recipe.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (!response.ok) {
        throw new Error("Gagal memperbarui status resep.");
      }
    } catch (err) {
      setStatus(previous);
      setActionError(
        err instanceof Error ? err.message : "Gagal mengubah status.",
      );
    } finally {
      setStatusUpdating(false);
    }
  }

  async function handleCompleteCookingMode() {
    if (status !== "cooked") {
      await handleStatusChange("cooked");
    }
    setCookingModeOpen(false);
    cookingTriggerRef.current?.focus();
  }

  async function handleAddNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = noteInput.trim();
    if (!trimmed) return;

    setSavingNote(true);
    setActionError(null);
    try {
      const response = await fetch(`/api/recipes/${recipe.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ addNote: trimmed }),
      });

      const body = (await response.json().catch(() => null)) as {
        note?: { id: string; note: string; created_at: string };
        error?: string;
      } | null;

      if (!response.ok || !body?.note) {
        throw new Error(body?.error || "Gagal menyimpan catatan.");
      }

      setNotes((prev) => [{ ...body.note!, source_post: null }, ...prev]);
      setNoteInput("");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal menyimpan catatan.",
      );
    } finally {
      setSavingNote(false);
    }
  }

  async function handleDeleteNote(noteId: string) {
    setActionError(null);
    const previous = notes;
    setNotes((prev) => prev.filter((item) => item.id !== noteId));

    try {
      const response = await fetch(`/api/recipes/${recipe.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deleteNoteId: noteId }),
      });

      if (!response.ok) {
        throw new Error("Gagal menghapus catatan.");
      }
    } catch (err) {
      setNotes(previous);
      setActionError(
        err instanceof Error ? err.message : "Gagal menghapus catatan.",
      );
    }
  }

  async function handleDeleteRecipe() {
    setDeleting(true);
    setActionError(null);
    try {
      const response = await fetch(`/api/recipes/${recipe.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Gagal menghapus resep.");
      }

      router.push("/");
      router.refresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal menghapus resep.",
      );
      setDeleteDialogOpen(false);
      setDeleting(false);
    }
  }

  const checkedCount = recipe.ingredients.filter(
    (item) => checkedIds[item.id],
  ).length;

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="ds-transition inline-flex min-h-11 items-center gap-2 rounded-lg pr-3 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          <IconArrowLeft className="h-4 w-4" />
          <span>Kembali ke Koleksi</span>
        </Link>

        <button
          ref={deleteTriggerRef}
          type="button"
          onClick={() => setDeleteDialogOpen(true)}
          className="ds-transition inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)]"
        >
          <IconTrash className="h-4 w-4" />
          <span>Hapus Resep</span>
        </button>
      </div>

      <section
        className={`grid grid-cols-1 gap-6 border-b border-[var(--border-hairline)] pb-7 ${
          recipe.thumbnail_url ? "lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-9" : ""
        }`}
      >
        {recipe.thumbnail_url ? (
          <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)]">
            <RecipeCover
              title={recipe.title}
              thumbnailUrl={recipe.thumbnail_url}
              platformLabel={recipe.source_post?.platform ?? null}
              aspectClass="aspect-[4/3]"
              priority
            />
          </div>
        ) : null}

        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span
              className={`inline-flex items-center rounded-md px-2 py-0.5 font-semibold ${
                recipe.source_type === "ai_reconstructed"
                  ? "bg-[var(--ai-bg)] text-[var(--ai-ink)]"
                  : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
              }`}
            >
              {formatSourceTypeLabel(recipe.source_type)}
            </span>
            <span className="tabular-nums inline-flex items-center gap-1 text-[var(--ink-secondary)]">
              <IconClock className="h-3.5 w-3.5" />
              {formatDurationMinutes(recipe.total_time_minutes)}
            </span>
            <span className="tabular-nums inline-flex items-center gap-1 text-[var(--ink-secondary)]">
              <IconUsers className="h-3.5 w-3.5" />
              {recipe.servings} porsi awal
            </span>
          </div>

          <h1 className="font-editorial text-[clamp(1.75rem,4vw,2.65rem)] leading-[1.12] font-semibold tracking-tight text-[var(--ink-primary)]">
            {recipe.title}
          </h1>

          {recipe.description ? (
            <p className="max-w-2xl text-sm leading-7 text-[var(--ink-secondary)] sm:text-base">
              {recipe.description}
            </p>
          ) : null}

          {recipe.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {recipe.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-secondary)]"
                >
                  #{tag}
                </span>
              ))}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <div
              role="group"
              aria-label="Status masak resep"
              className="flex flex-wrap gap-2"
            >
              {STATUS_OPTIONS.map((option) => {
                const active = status === option;
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={active}
                    disabled={statusUpdating}
                    onClick={() => handleStatusChange(option)}
                    className={`ds-transition inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3.5 text-sm font-medium ${
                      active
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-soft-ink)]"
                        : "border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    {active ? <IconCheck className="h-4 w-4" /> : null}
                    <span>{formatRecipeStatusLabel(option)}</span>
                  </button>
                );
              })}
            </div>

            {recipe.source_post ? (
              <a
                href={recipe.source_post.canonical_url}
                target="_blank"
                rel="noopener noreferrer"
                className="ds-transition inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-[var(--accent-text)] underline hover:opacity-80"
              >
                <span>Sumber ({recipe.source_post.platform})</span>
                <IconExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {justMergedVariant ? (
        <div
          role="status"
          className="rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-3 text-sm font-medium text-[var(--accent-soft-ink)]"
        >
          Varian resep berhasil digabungkan ke Catatan dapur di bawah.
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-[var(--danger)]"
        >
          {actionError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,330px)_1fr] lg:items-start">
        <section
          aria-labelledby="ingredients-heading"
          className="flex flex-col gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:sticky lg:top-24"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3.5">
            <div>
              <h2
                id="ingredients-heading"
                className="font-editorial text-xl font-semibold text-[var(--ink-primary)]"
              >
                Bahan-bahan
              </h2>
              <p className="tabular-nums mt-0.5 text-xs text-[var(--ink-secondary)]">
                {checkedCount} dari {recipe.ingredients.length} bahan siap
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                aria-label="Kurangi porsi"
                disabled={targetServings <= 1}
                onClick={() =>
                  setTargetServings((prev) => Math.max(1, prev - 1))
                }
                className="ds-transition inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-control)] bg-[var(--bg-canvas)] text-base font-bold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
              >
                -
              </button>
              <span className="tabular-nums min-w-[58px] text-center text-xs font-bold text-[var(--ink-primary)]">
                {targetServings} porsi
              </span>
              <button
                type="button"
                aria-label="Tambah porsi"
                disabled={targetServings >= 20}
                onClick={() =>
                  setTargetServings((prev) => Math.min(20, prev + 1))
                }
                className="ds-transition inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-control)] bg-[var(--bg-canvas)] text-base font-bold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
              >
                +
              </button>
            </div>
          </div>

          {targetServings !== recipe.servings ? (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--accent-soft)] px-3 py-2 text-xs text-[var(--accent-soft-ink)]">
              <span>Disesuaikan dari {recipe.servings} porsi awal.</span>
              <button
                type="button"
                onClick={() => setTargetServings(recipe.servings || 2)}
                className="font-bold underline"
              >
                Reset
              </button>
            </div>
          ) : null}

          <ul className="flex flex-col divide-y divide-[var(--border-hairline)]">
            {recipe.ingredients.map((item) => {
              const checked = Boolean(checkedIds[item.id]);
              const amountText = formatScaledAmount(
                item.amount,
                recipe.servings || 2,
                targetServings,
              );
              const unitPart =
                item.amount !== null && item.unit ? ` ${item.unit}` : "";

              return (
                <li key={item.id} className="py-1">
                  <label className="flex min-h-11 items-start gap-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setCheckedIds((prev) => ({
                          ...prev,
                          [item.id]: !prev[item.id],
                        }))
                      }
                      className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]"
                    />
                    <span
                      className={`leading-6 ${
                        checked
                          ? "text-[var(--ink-secondary)] line-through"
                          : "text-[var(--ink-primary)]"
                      }`}
                    >
                      <strong className="tabular-nums font-semibold">
                        {amountText}
                        {unitPart}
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

        <div className="flex flex-col gap-8">
          <section
            aria-labelledby="steps-heading"
            className="flex flex-col gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-7"
          >
            <h2
              id="steps-heading"
              className="font-editorial border-b border-[var(--border-hairline)] pb-3 text-xl font-semibold text-[var(--ink-primary)]"
            >
              Langkah memasak
            </h2>

            <ol className="flex flex-col divide-y divide-[var(--border-hairline)]">
              {recipe.steps.map((step) => {
                const stepNum = String(step.step_number).padStart(2, "0");

                return (
                  <li
                    key={step.id}
                    className="flex gap-4 py-5 first:pt-2 last:pb-1 sm:gap-5"
                  >
                    <span
                      aria-hidden="true"
                      className="font-editorial tabular-nums w-8 shrink-0 pt-0.5 text-xl font-medium italic text-[var(--spice)] sm:text-2xl"
                    >
                      {stepNum}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="text-base leading-7 text-[var(--ink-primary)]">
                        {step.instruction}
                      </p>
                      {step.timer_seconds ? (
                        <StepCountdownTimer seconds={step.timer_seconds} />
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          <section
            aria-labelledby="notes-heading"
            className="flex flex-col gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-7"
          >
            <div>
              <h2
                id="notes-heading"
                className="font-editorial text-xl font-semibold text-[var(--ink-primary)]"
              >
                Catatan dapur dan varian
              </h2>
              <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                Catat penyesuaian rasa setelah mencoba resep ini atau simpan
                referensi video varian lain.
              </p>
            </div>

            <form
              onSubmit={handleAddNote}
              className="flex flex-col gap-2.5 sm:flex-row"
            >
              <div className="flex flex-1 flex-col gap-1">
                <label htmlFor="new-recipe-note" className="sr-only">
                  Tambah catatan dapur
                </label>
                <input
                  id="new-recipe-note"
                  type="text"
                  value={noteInput}
                  onChange={(event) => setNoteInput(event.target.value)}
                  placeholder="Contoh: garam dikurangi setengah sendok, tambah cabe rawit"
                  className="min-h-11 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]"
                />
              </div>
              <button
                type="submit"
                disabled={savingNote || !noteInput.trim()}
                className="ds-transition inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                {savingNote ? "Menyimpan..." : "Tambah Catatan"}
              </button>
            </form>

            {notes.length === 0 ? (
              <p className="text-sm text-[var(--ink-secondary)]">
                Belum ada catatan untuk resep ini.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-[var(--border-hairline)]">
                {notes.map((item) => {
                  const noteDate = formatIndonesianDate(item.created_at);
                  return (
                    <li
                      key={item.id}
                      className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1"
                    >
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="leading-6 text-[var(--ink-primary)]">
                          {item.note}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-secondary)]">
                          {noteDate ? <span>{noteDate}</span> : null}
                          {item.source_post ? (
                            <a
                              href={item.source_post.canonical_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-[var(--accent-text)] underline"
                            >
                              <span>
                                Buka video varian ({item.source_post.platform})
                              </span>
                              <IconExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : null}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Hapus catatan"
                        onClick={() => handleDeleteNote(item.id)}
                        className="ds-transition inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                      >
                        <IconTrash className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      {recipe.steps.length > 0 ? (
        <div className="sticky bottom-[74px] z-20 rounded-xl bg-[var(--band-dark)] p-3.5 text-[var(--band-dark-ink)] shadow-lg md:bottom-4">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="tabular-nums">
              <p className="text-xs text-[var(--band-dark-muted)]">
                Siap di dapur · {targetServings} porsi
              </p>
              <p className="font-editorial text-base font-semibold text-[var(--band-dark-ink)]">
                {recipe.steps.length} langkah ·{" "}
                {formatDurationMinutes(recipe.total_time_minutes)}
              </p>
            </div>
            <button
              ref={cookingTriggerRef}
              type="button"
              onClick={() => setCookingModeOpen(true)}
              className="ds-transition inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#FAF6EF] px-5 text-sm font-semibold text-[#16462A] hover:bg-[#E7F2E9]"
            >
              <IconPlay className="h-4 w-4" />
              <span>Mulai Masak</span>
            </button>
          </div>
        </div>
      ) : null}

      {cookingModeOpen ? (
        <CookingMode
          title={recipe.title}
          baseServings={recipe.servings || 2}
          targetServings={targetServings}
          ingredients={recipe.ingredients}
          steps={recipe.steps}
          markingCooked={statusUpdating}
          onClose={() => {
            setCookingModeOpen(false);
            cookingTriggerRef.current?.focus();
          }}
          onCompleteCooked={handleCompleteCookingMode}
        />
      ) : null}

      {deleteDialogOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          onClick={(event) => {
            if (event.target === event.currentTarget && !deleting) {
              setDeleteDialogOpen(false);
              deleteTriggerRef.current?.focus();
            }
          }}
        >
          <div className="w-full max-w-sm rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-lg">
            <h2
              id="delete-dialog-title"
              className="font-editorial text-lg font-semibold text-[var(--ink-primary)]"
            >
              Hapus resep ini?
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-[var(--ink-secondary)]">
              Resep &ldquo;{recipe.title}&rdquo; beserta bahan, langkah, dan
              catatannya akan dihapus permanen dari koleksimu.
            </p>
            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-end">
              <button
                ref={cancelDeleteRef}
                type="button"
                disabled={deleting}
                onClick={() => {
                  setDeleteDialogOpen(false);
                  deleteTriggerRef.current?.focus();
                }}
                className="ds-transition inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteRecipe}
                className="ds-transition inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 text-sm font-semibold text-[var(--danger)] hover:opacity-90 disabled:opacity-60"
              >
                {deleting ? "Menghapus..." : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
