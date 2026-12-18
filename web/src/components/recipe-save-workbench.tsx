"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  DuplicateHighlightCard,
  type DuplicateMatchItem,
  type SecondaryDuplicateMatch,
} from "@/components/duplicate-highlight-card";
import { IconCheck, IconImage, IconLink, IconPlus, IconTrash } from "@/components/icons";
import { RecipeCover } from "@/components/recipe-cover";
import { formatSourceTypeLabel } from "@/lib/recipes/format";
import type { ExtractedRecipe, Platform, SourceType } from "@/types/database";

interface RecipeSaveWorkbenchProps {
  initialSourceUrl: string;
  initialCaption: string;
  detectedPlatform: Platform | null;
  fromShareTarget: boolean;
}

interface EditableIngredient {
  key: string;
  name: string;
  amount: string;
  unit: string;
  notes: string;
}

interface EditableStep {
  key: string;
  instruction: string;
  timerMinutes: string;
}

type InputMode = "url" | "extract" | "manual";
type StepState = "pending" | "active" | "done" | "error";

interface IngestProgress {
  normalize: StepState;
  worker: StepState;
  ai: StepState;
  duplicate: StepState;
}

const IDLE_PROGRESS: IngestProgress = {
  normalize: "pending",
  worker: "pending",
  ai: "pending",
  duplicate: "pending",
};

let rowCounter = 0;
function nextKey(prefix: string) {
  rowCounter += 1;
  return `${prefix}-${rowCounter}`;
}

function emptyDraft(): {
  title: string;
  description: string;
  sourceType: SourceType;
  servings: string;
  totalTimeMinutes: string;
  tagsText: string;
  ingredients: EditableIngredient[];
  steps: EditableStep[];
} {
  return {
    title: "",
    description: "",
    sourceType: "manual",
    servings: "2",
    totalTimeMinutes: "",
    tagsText: "",
    ingredients: [
      { key: nextKey("ing"), name: "", amount: "", unit: "", notes: "" },
    ],
    steps: [{ key: nextKey("step"), instruction: "", timerMinutes: "" }],
  };
}

function draftFromExtracted(recipe: ExtractedRecipe) {
  return {
    title: recipe.title,
    description: recipe.description ?? "",
    sourceType: recipe.source_type,
    servings: String(recipe.servings || 2),
    totalTimeMinutes:
      recipe.total_time_minutes !== null
        ? String(recipe.total_time_minutes)
        : "",
    tagsText: recipe.tags.join(", "),
    ingredients:
      recipe.ingredients.length > 0
        ? recipe.ingredients.map((item) => ({
            key: nextKey("ing"),
            name: item.name,
            amount: item.amount !== null ? String(item.amount) : "",
            unit: item.unit ?? "",
            notes: item.notes ?? "",
          }))
        : [{ key: nextKey("ing"), name: "", amount: "", unit: "", notes: "" }],
    steps:
      recipe.steps.length > 0
        ? recipe.steps.map((step) => ({
            key: nextKey("step"),
            instruction: step.instruction,
            timerMinutes:
              step.timer_seconds !== null
                ? String(Math.max(1, Math.round(step.timer_seconds / 60)))
                : "",
          }))
        : [{ key: nextKey("step"), instruction: "", timerMinutes: "" }],
  };
}

export function RecipeSaveWorkbench({
  initialSourceUrl,
  initialCaption,
  detectedPlatform,
  fromShareTarget,
}: RecipeSaveWorkbenchProps) {
  const router = useRouter();
  const [inputMode, setInputMode] = useState<InputMode>(
    initialSourceUrl || fromShareTarget ? "url" : "url",
  );
  const [sourceUrl, setSourceUrl] = useState(initialSourceUrl);
  const [caption, setCaption] = useState(initialCaption);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [mediaStageNote, setMediaStageNote] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);

  const [ingestingUrl, setIngestingUrl] = useState(false);
  const [ingestProgress, setIngestProgress] =
    useState<IngestProgress>(IDLE_PROGRESS);
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [fallbackSuggested, setFallbackSuggested] = useState(false);

  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [hasExtracted, setHasExtracted] = useState(false);

  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const [duplicateMatch, setDuplicateMatch] =
    useState<DuplicateMatchItem | null>(null);
  const [otherMatches, setOtherMatches] = useState<SecondaryDuplicateMatch[]>(
    [],
  );
  const [duplicateCheckedKey, setDuplicateCheckedKey] = useState<string | null>(
    null,
  );
  const [duplicateDismissed, setDuplicateDismissed] = useState(false);
  const [mergingVariant, setMergingVariant] = useState(false);
  const [mergeError, setMergeError] = useState<string | null>(null);

  const [draft, setDraft] = useState(() => emptyDraft());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const duplicateSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!imagePreviewUrl) return;
    return () => {
      URL.revokeObjectURL(imagePreviewUrl);
    };
  }, [imagePreviewUrl]);

  const runDuplicateCheck = useCallback(
    async (payload: {
      title: string;
      ingredients: string[];
      steps: string[];
      sourceUrl?: string;
    }): Promise<DuplicateMatchItem | null> => {
      const checkKey = JSON.stringify({
        title: payload.title.trim().toLowerCase(),
        ingredients: payload.ingredients.map((i) => i.trim().toLowerCase()),
        sourceUrl: (payload.sourceUrl ?? "").trim(),
      });

      setCheckingDuplicate(true);
      setMergeError(null);
      try {
        const response = await fetch("/api/recipes/check-duplicate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: payload.title,
            ingredients: payload.ingredients,
            steps: payload.steps,
            sourceUrl: payload.sourceUrl || null,
          }),
        });

        if (!response.ok) {
          setDuplicateCheckedKey(checkKey);
          return null;
        }

        const data = (await response.json()) as {
          hasDuplicate: boolean;
          topMatch: DuplicateMatchItem | null;
          otherMatches: SecondaryDuplicateMatch[];
        };

        setDuplicateCheckedKey(checkKey);
        if (data.hasDuplicate && data.topMatch) {
          setDuplicateMatch(data.topMatch);
          setOtherMatches(data.otherMatches ?? []);
          setDuplicateDismissed(false);
          return data.topMatch;
        }

        setDuplicateMatch(null);
        setOtherMatches([]);
        return null;
      } catch {
        return null;
      } finally {
        setCheckingDuplicate(false);
      }
    },
    [],
  );

  // Lapis 1 instan saat URL tiba dari Share Target Android
  useEffect(() => {
    if (!initialSourceUrl) return;
    const controller = new AbortController();

    fetch("/api/recipes/check-duplicate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "",
        ingredients: [],
        steps: [],
        sourceUrl: initialSourceUrl,
      }),
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            hasDuplicate?: boolean;
            topMatch?: DuplicateMatchItem | null;
            otherMatches?: SecondaryDuplicateMatch[];
          } | null,
        ) => {
          if (data?.hasDuplicate && data.topMatch) {
            setDuplicateMatch(data.topMatch);
            setOtherMatches(data.otherMatches ?? []);
            setDuplicateDismissed(false);
          }
        },
      )
      .catch(() => {});

    return () => controller.abort();
  }, [initialSourceUrl]);

  function clearImage() {
    setImageFile(null);
    setImagePreviewUrl(null);
  }

  function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    setExtractError(null);
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      clearImage();
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      setExtractError("Ukuran foto maksimal 4 MB.");
      event.target.value = "";
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setExtractError("Format foto harus JPG, PNG, atau WebP.");
      event.target.value = "";
      return;
    }

    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
  }

  async function handleAutoIngestUrl(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIngestError(null);
    setFallbackSuggested(false);
    setSaveError(null);
    setMediaStageNote(null);
    setDuplicateMatch(null);
    setOtherMatches([]);
    setDuplicateDismissed(false);

    const trimmedUrl = sourceUrl.trim();
    if (!trimmedUrl) {
      setIngestError(
        "Tempel URL postingan TikTok, Instagram, atau YouTube terlebih dahulu.",
      );
      return;
    }

    setIngestingUrl(true);
    setIngestProgress({
      normalize: "done",
      worker: "active",
      ai: "pending",
      duplicate: "pending",
    });

    const stageTimer = window.setTimeout(() => {
      setIngestProgress((prev) =>
        prev.worker === "active"
          ? { ...prev, worker: "done", ai: "active" }
          : prev,
      );
    }, 3500);

    try {
      const response = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmedUrl }),
      });

      window.clearTimeout(stageTimer);

      const body = (await response.json().catch(() => null)) as {
        ok?: boolean;
        cached?: boolean;
        fallbackRequired?: boolean;
        workerFallbackNotice?: string;
        recipe?: ExtractedRecipe;
        rawCaption?: string;
        sourcePost?: {
          canonical_url?: string;
          platform?: string;
          thumbnail_url?: string | null;
          media_stage?: string | null;
        };
        error?: string;
      } | null;

      if (!response.ok || !body?.ok || !body.recipe) {
        setIngestProgress({
          normalize: "done",
          worker: "error",
          ai: "pending",
          duplicate: "pending",
        });
        setIngestError(
          body?.error ||
            "Gagal menarik postingan secara otomatis. Gunakan form tempel caption atau screenshot di bawah.",
        );
        setFallbackSuggested(Boolean(body?.fallbackRequired ?? true));
        return;
      }

      const resolvedUrl = body.sourcePost?.canonical_url || trimmedUrl;
      setSourceUrl(resolvedUrl);
      if (body.rawCaption) setCaption(body.rawCaption);
      setThumbnailUrl(body.sourcePost?.thumbnail_url ?? null);

      if (body.cached) {
        setMediaStageNote("Diambil instan dari cache postingan yang sudah pernah diekstrak.");
      } else if (body.workerFallbackNotice) {
        setMediaStageNote(body.workerFallbackNotice);
      } else if (body.sourcePost?.media_stage) {
        const stageLabels: Record<string, string> = {
          caption: "Sumber bacaan: caption postingan.",
          subtitles: "Sumber bacaan: transkrip subtitle video.",
          audio: "Sumber bacaan: audio voiceover video.",
          keyframes: "Sumber bacaan: potongan frame visual video.",
          thumbnail: "Sumber bacaan: gambar pratinjau postingan.",
        };
        setMediaStageNote(stageLabels[body.sourcePost.media_stage] ?? null);
      }

      setDraft(draftFromExtracted(body.recipe));
      setHasExtracted(true);
      setIngestProgress({
        normalize: "done",
        worker: "done",
        ai: "done",
        duplicate: "active",
      });

      const found = await runDuplicateCheck({
        title: body.recipe.title,
        ingredients: body.recipe.ingredients.map((item) => item.name),
        steps: body.recipe.steps.map((step) => step.instruction),
        sourceUrl: resolvedUrl,
      });

      setIngestProgress({
        normalize: "done",
        worker: "done",
        ai: "done",
        duplicate: "done",
      });

      if (found) {
        window.setTimeout(() => {
          duplicateSectionRef.current?.scrollIntoView({
            behavior: "auto",
            block: "start",
          });
        }, 50);
      }
    } catch (err) {
      window.clearTimeout(stageTimer);
      setIngestProgress({
        normalize: "done",
        worker: "error",
        ai: "pending",
        duplicate: "pending",
      });
      setIngestError(
        err instanceof Error
          ? err.message
          : "Gagal menghubungi layanan penarik URL.",
      );
      setFallbackSuggested(true);
    } finally {
      setIngestingUrl(false);
    }
  }

  async function handleExtract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setExtractError(null);
    setSaveError(null);
    setDuplicateMatch(null);
    setOtherMatches([]);
    setDuplicateDismissed(false);

    if (!caption.trim() && !imageFile) {
      setExtractError(
        "Masukkan caption/nama masakan atau pilih foto masakan terlebih dahulu.",
      );
      return;
    }

    setExtracting(true);
    try {
      const formData = new FormData();
      if (caption.trim()) formData.append("caption", caption.trim());
      if (sourceUrl.trim()) formData.append("sourceUrl", sourceUrl.trim());
      if (imageFile) formData.append("image", imageFile);

      const response = await fetch("/api/recipes/extract", {
        method: "POST",
        body: formData,
      });

      const body = (await response.json().catch(() => null)) as {
        recipe?: ExtractedRecipe;
        parsedUrl?: { normalizedUrl: string } | null;
        error?: string;
      } | null;

      if (!response.ok || !body?.recipe) {
        throw new Error(
          body?.error || "Gagal memproses resep. Coba ulangi beberapa saat lagi.",
        );
      }

      const resolvedUrl = body.parsedUrl?.normalizedUrl || sourceUrl.trim();
      if (body.parsedUrl?.normalizedUrl) {
        setSourceUrl(body.parsedUrl.normalizedUrl);
      }

      setDraft(draftFromExtracted(body.recipe));
      setHasExtracted(true);

      const found = await runDuplicateCheck({
        title: body.recipe.title,
        ingredients: body.recipe.ingredients.map((item) => item.name),
        steps: body.recipe.steps.map((step) => step.instruction),
        sourceUrl: resolvedUrl,
      });

      if (found) {
        window.setTimeout(() => {
          duplicateSectionRef.current?.scrollIntoView({
            behavior: "auto",
            block: "start",
          });
        }, 50);
      }
    } catch (err) {
      setExtractError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat meracik resep.",
      );
    } finally {
      setExtracting(false);
    }
  }

  async function handleMergeVariant(noteText: string) {
    if (!duplicateMatch) return;

    setMergingVariant(true);
    setMergeError(null);
    try {
      const response = await fetch(
        `/api/recipes/${duplicateMatch.id}/merge-variant`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            note: noteText,
            sourceUrl: sourceUrl.trim() || null,
            rawCaption: caption.trim() || null,
          }),
        },
      );

      const body = (await response.json().catch(() => null)) as {
        recipeId?: string;
        error?: string;
      } | null;

      if (!response.ok) {
        throw new Error(body?.error || "Gagal menggabungkan varian ke resep lama.");
      }

      router.push(`/recipe/${duplicateMatch.id}?merged=1#notes-heading`);
      router.refresh();
    } catch (err) {
      setMergeError(
        err instanceof Error ? err.message : "Gagal menggabungkan varian.",
      );
    } finally {
      setMergingVariant(false);
    }
  }

  async function handleSaveRecipe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveError(null);

    const trimmedTitle = draft.title.trim();
    if (!trimmedTitle) {
      setSaveError("Judul resep wajib diisi.");
      return;
    }

    const cleanIngredients = draft.ingredients
      .map((item) => {
        const name = item.name.trim();
        const rawAmount = item.amount.trim().replace(",", ".");
        const parsedAmount =
          rawAmount.length > 0 ? Number.parseFloat(rawAmount) : null;
        return {
          name,
          amount:
            parsedAmount !== null &&
            Number.isFinite(parsedAmount) &&
            parsedAmount >= 0
              ? parsedAmount
              : null,
          unit: item.unit.trim() || null,
          notes: item.notes.trim() || null,
        };
      })
      .filter((item) => item.name.length > 0);

    if (cleanIngredients.length === 0) {
      setSaveError("Isi minimal satu bahan terlebih dahulu.");
      return;
    }

    const cleanSteps = draft.steps
      .map((step, index) => {
        const rawMin = step.timerMinutes.trim().replace(",", ".");
        const parsedMin = rawMin.length > 0 ? Number.parseFloat(rawMin) : null;
        return {
          step_number: index + 1,
          instruction: step.instruction.trim(),
          timer_seconds:
            parsedMin !== null && Number.isFinite(parsedMin) && parsedMin > 0
              ? Math.round(parsedMin * 60)
              : null,
        };
      })
      .filter((step) => step.instruction.length > 0);

    if (cleanSteps.length === 0) {
      setSaveError("Isi minimal satu langkah memasak.");
      return;
    }

    const currentKey = JSON.stringify({
      title: trimmedTitle.toLowerCase(),
      ingredients: cleanIngredients.map((i) => i.name.toLowerCase()),
      sourceUrl: sourceUrl.trim(),
    });

    if (!duplicateDismissed && duplicateCheckedKey !== currentKey) {
      const found = await runDuplicateCheck({
        title: trimmedTitle,
        ingredients: cleanIngredients.map((i) => i.name),
        steps: cleanSteps.map((s) => s.instruction),
        sourceUrl: sourceUrl.trim(),
      });

      if (found) {
        window.setTimeout(() => {
          duplicateSectionRef.current?.scrollIntoView({
            behavior: "auto",
            block: "start",
          });
        }, 50);
        return;
      }
    }

    const parsedServings = Number.parseInt(draft.servings, 10);
    const parsedTotalMinutes = Number.parseInt(draft.totalTimeMinutes, 10);
    const tags = draft.tagsText
      .split(",")
      .map((tag) => tag.toLowerCase().replace(/^#+/, "").trim())
      .filter((tag) => tag.length > 0);

    setSaving(true);
    try {
      const response = await fetch("/api/recipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          description: draft.description.trim() || null,
          source_type: draft.sourceType,
          servings:
            Number.isFinite(parsedServings) && parsedServings > 0
              ? parsedServings
              : 2,
          total_time_minutes:
            Number.isFinite(parsedTotalMinutes) && parsedTotalMinutes >= 0
              ? parsedTotalMinutes
              : null,
          ingredients: cleanIngredients,
          steps: cleanSteps,
          tags,
          sourceUrl: sourceUrl.trim() || null,
          rawCaption: caption.trim() || null,
          thumbnailUrl: thumbnailUrl || null,
          status: "saved",
        }),
      });

      const body = (await response.json().catch(() => null)) as {
        id?: string;
        error?: string;
      } | null;

      if (!response.ok || !body?.id) {
        throw new Error(body?.error || "Gagal menyimpan resep ke koleksi.");
      }

      router.push(`/recipe/${body.id}`);
      router.refresh();
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Gagal menyimpan resep.",
      );
    } finally {
      setSaving(false);
    }
  }

  const showEditor = inputMode === "manual" || hasExtracted;
  const showDuplicateCard = Boolean(duplicateMatch && !duplicateDismissed);
  const showTimeline =
    ingestingUrl ||
    ingestProgress.normalize !== "pending" ||
    ingestProgress.worker !== "pending";

  const timelineItems: Array<{
    key: keyof IngestProgress;
    stepLabel: string;
    title: string;
    detail: string;
  }> = [
    {
      key: "normalize",
      stepLabel: "Tahap 1",
      title: "Normalisasi tautan & cek cache",
      detail: "Membersihkan parameter tracking dan memeriksa cache postingan.",
    },
    {
      key: "worker",
      stepLabel: "Tahap 2",
      title: "Tarik caption, subtitle, atau audio (yt-dlp)",
      detail: "Mengambil teks deskripsi, transkrip, atau suara voiceover dari video.",
    },
    {
      key: "ai",
      stepLabel: "Tahap 3",
      title: "Susun bahan, takaran, & langkah (Gemini)",
      detail: "Merapikan resep ke format siap masak dan mendeteksi timer.",
    },
    {
      key: "duplicate",
      stepLabel: "Tahap 4",
      title: "Cek kemiripan di koleksimu (pgvector)",
      detail: "Membandingkan judul dan bahan inti dengan resep yang sudah tersimpan.",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {fromShareTarget ? (
        <section
          aria-label="Informasi tautan dari menu Share"
          className="rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-4 text-sm text-[var(--accent-soft-ink)]"
        >
          <p className="font-semibold">
            Tautan diterima dari menu Share
            {detectedPlatform && detectedPlatform !== "manual"
              ? ` (${detectedPlatform})`
              : ""}
          </p>
          <p className="mt-1 leading-6">
            Klik <strong>Tarik Resep Otomatis</strong> di bawah untuk memproses
            tautan lewat worker yt-dlp, atau pindah ke tab Teks / Foto bila
            postingan bersifat privat.
          </p>
        </section>
      ) : null}

      <div
        role="tablist"
        aria-label="Cara memasukkan resep"
        className="grid max-w-lg grid-cols-3 gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={inputMode === "url"}
          onClick={() => setInputMode("url")}
          className={`ds-transition min-h-11 rounded-full px-3 text-xs font-semibold sm:text-sm ${
            inputMode === "url"
              ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] ring-1 ring-[var(--border-control)]"
              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          }`}
        >
          Tarik URL
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={inputMode === "extract"}
          onClick={() => setInputMode("extract")}
          className={`ds-transition min-h-11 rounded-full px-3 text-xs font-semibold sm:text-sm ${
            inputMode === "extract"
              ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] ring-1 ring-[var(--border-control)]"
              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          }`}
        >
          Teks / Foto
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={inputMode === "manual"}
          onClick={() => {
            setInputMode("manual");
            if (!hasExtracted && draft.sourceType !== "manual") {
              setDraft((prev) => ({ ...prev, sourceType: "manual" }));
            }
          }}
          className={`ds-transition min-h-11 rounded-full px-3 text-xs font-semibold sm:text-sm ${
            inputMode === "manual"
              ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] ring-1 ring-[var(--border-control)]"
              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          }`}
        >
          Tulis Manual
        </button>
      </div>

      {inputMode === "url" ? (
        <section className="flex flex-col gap-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6">
          <form onSubmit={handleAutoIngestUrl} noValidate className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="auto-source-url"
                className="text-sm font-medium text-[var(--ink-primary)]"
              >
                Tempel tautan TikTok, Instagram Reels, atau YouTube Shorts
              </label>
              <div className="relative flex items-center">
                <IconLink className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--ink-secondary)]" />
                <input
                  id="auto-source-url"
                  type="url"
                  value={sourceUrl}
                  onChange={(event) => setSourceUrl(event.target.value)}
                  placeholder="https://www.youtube.com/shorts/... atau vt.tiktok.com/..."
                  className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-subtle)] pr-4 pl-10 text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={ingestingUrl || checkingDuplicate}
                className="ds-transition inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--accent)] px-6 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
              >
                {ingestingUrl
                  ? "Menarik dan meracik resep..."
                  : "Tarik Resep Otomatis"}
              </button>
              <button
                type="button"
                onClick={() => setInputMode("extract")}
                className="ds-transition inline-flex min-h-11 items-center rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                Atau tempel caption / foto
              </button>
            </div>
          </form>

          {showTimeline ? (
            <div
              aria-label="Status proses penarikan URL"
              role="status"
              aria-live="polite"
              className="border-t border-[var(--border-hairline)] pt-5"
            >
              <ol className="flex flex-col">
                {timelineItems.map((item, idx) => {
                  const state = ingestProgress[item.key];
                  const dotClass =
                    state === "done"
                      ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                      : state === "active"
                        ? "border-2 border-[var(--accent)] bg-[var(--accent-soft)]"
                        : state === "error"
                          ? "bg-[var(--danger-border)] text-white"
                          : "border-2 border-[var(--border-control)] bg-[var(--bg-surface)]";

                  return (
                    <li key={item.key} className="relative flex gap-4 pb-5 last:pb-0">
                      <div className="w-16 shrink-0 pt-0.5 text-right text-xs font-semibold text-[var(--ink-secondary)]">
                        {item.stepLabel}
                      </div>
                      <div className="relative flex flex-col items-center">
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${dotClass}`}
                        >
                          {state === "done" ? (
                            <IconCheck className="h-3 w-3" />
                          ) : null}
                        </span>
                        {idx < timelineItems.length - 1 ? (
                          <span
                            aria-hidden="true"
                            className="mt-1 w-0 flex-1 border-l-2 border-dashed border-[var(--border-control)]"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-semibold ${
                            state === "error"
                              ? "text-[var(--danger)]"
                              : state === "pending"
                                ? "text-[var(--ink-secondary)]"
                                : "text-[var(--ink-primary)]"
                          }`}
                        >
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs leading-5 text-[var(--ink-secondary)]">
                          {item.detail}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}

          {mediaStageNote ? (
            <div className="rounded-xl bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent-soft-ink)]">
              {mediaStageNote}
            </div>
          ) : null}

          {ingestError ? (
            <div
              role="alert"
              className="flex flex-col items-start gap-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-sm text-[var(--danger)]"
            >
              <p className="leading-6">{ingestError}</p>
              {fallbackSuggested ? (
                <button
                  type="button"
                  onClick={() => setInputMode("extract")}
                  className="ds-transition inline-flex min-h-11 items-center rounded-full border border-[var(--danger-border)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--bg-subtle)]"
                >
                  Lanjut dengan Tempel Caption / Screenshot
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {inputMode === "extract" ? (
        <form
          onSubmit={handleExtract}
          noValidate
          className="flex flex-col gap-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
        >
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="source-url"
              className="text-sm font-medium text-[var(--ink-primary)]"
            >
              URL postingan asli (opsional)
            </label>
            <input
              id="source-url"
              type="url"
              value={sourceUrl}
              onChange={(event) => setSourceUrl(event.target.value)}
              placeholder="https://www.instagram.com/reel/... atau link TikTok"
              className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-subtle)] px-4 text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="recipe-caption"
              className="text-sm font-medium text-[var(--ink-primary)]"
            >
              Caption resep, daftar bahan, atau nama hidangan
            </label>
            <textarea
              id="recipe-caption"
              rows={5}
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              placeholder="Tempel caption dari postingan, atau cukup tulis nama makanan yang ingin dibuatkan resepnya (contoh: Ayam goreng bawang putih crispy 2 porsi)"
              className="w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-subtle)] p-3.5 text-base leading-6 text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label
              htmlFor="recipe-image"
              className="text-sm font-medium text-[var(--ink-primary)]"
            >
              Foto makanan atau screenshot resep (opsional, maks. 4 MB)
            </label>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <label
                htmlFor="recipe-image"
                className="ds-transition inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <IconImage className="h-4 w-4" />
                <span>{imageFile ? "Ganti Foto" : "Pilih Foto / Screenshot"}</span>
              </label>
              <input
                id="recipe-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageChange}
                className="sr-only"
              />
              {imageFile ? (
                <div className="flex items-center gap-2 text-sm text-[var(--ink-secondary)]">
                  <span className="max-w-[200px] truncate">{imageFile.name}</span>
                  <button
                    type="button"
                    onClick={clearImage}
                    className="ds-transition inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-[var(--danger)] underline hover:opacity-80"
                  >
                    Hapus
                  </button>
                </div>
              ) : (
                <span className="text-xs text-[var(--ink-secondary)]">
                  JPG, PNG, atau WebP
                </span>
              )}
            </div>

            {imagePreviewUrl ? (
              <div className="mt-1 aspect-[4/3] w-full max-w-xs overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imagePreviewUrl}
                  alt="Pratinjau foto masakan yang dipilih"
                  width={320}
                  height={240}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : null}
          </div>

          {extractError ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
            >
              {extractError}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={extracting || checkingDuplicate}
              className="ds-transition inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--accent)] px-6 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {extracting
                ? "Membaca bahan dan langkah..."
                : checkingDuplicate
                  ? "Mengecek kemiripan koleksi..."
                  : hasExtracted
                    ? "Racik Ulang Resep"
                    : "Racik Jadi Resep"}
            </button>
            {extracting || checkingDuplicate ? (
              <p
                role="status"
                aria-live="polite"
                className="text-sm text-[var(--ink-secondary)]"
              >
                {extracting
                  ? "Mengirim ke Gemini untuk menyusun bahan dan langkah..."
                  : "Membandingkan resep dengan koleksimu lewat pgvector..."}
              </p>
            ) : null}
          </div>
        </form>
      ) : null}

      <div ref={duplicateSectionRef}>
        {showDuplicateCard && duplicateMatch ? (
          <DuplicateHighlightCard
            key={`${duplicateMatch.id}-${duplicateMatch.matchType}-${draft.title}`}
            match={duplicateMatch}
            otherMatches={otherMatches}
            incomingTitle={draft.title}
            hasSourceUrl={Boolean(sourceUrl.trim())}
            merging={mergingVariant}
            mergeError={mergeError}
            onMergeVariant={handleMergeVariant}
            onKeepSeparate={() => setDuplicateDismissed(true)}
          />
        ) : null}
      </div>

      {showEditor ? (
        <form
          onSubmit={handleSaveRecipe}
          noValidate
          className="flex flex-col gap-6 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
            <div>
              <h2 className="text-lg font-bold text-[var(--ink-primary)]">
                {hasExtracted
                  ? "Periksa Hasil Racikan Sebelum Disimpan"
                  : "Tulis Resep Manual"}
              </h2>
              <p className="mt-0.5 text-sm text-[var(--ink-secondary)]">
                Kamu bisa mengubah takaran, langkah, atau tag sebelum masuk ke
                koleksi.
              </p>
            </div>
            <span
              className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold ${
                draft.sourceType === "ai_reconstructed"
                  ? "bg-[var(--ai-bg)] text-[var(--ai-ink)]"
                  : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
              }`}
            >
              {formatSourceTypeLabel(draft.sourceType)}
            </span>
          </div>

          {thumbnailUrl ? (
            <div className="max-w-xs overflow-hidden rounded-xl border border-[var(--border-hairline)]">
              <RecipeCover
                title={draft.title || "Resep baru"}
                thumbnailUrl={thumbnailUrl}
                aspectClass="aspect-[16/10]"
              />
            </div>
          ) : null}

          {draft.sourceType === "ai_reconstructed" ? (
            <div className="rounded-xl bg-[var(--ai-bg)] px-3.5 py-2.5 text-sm text-[var(--ai-ink)]">
              Takaran di bawah diperkirakan AI karena sumber tidak mencantumkan
              resep lengkap. Sesuaikan lagi dengan seleramu sebelum disimpan.
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label
                htmlFor="draft-title"
                className="text-sm font-medium text-[var(--ink-primary)]"
              >
                Judul resep
              </label>
              <input
                id="draft-title"
                type="text"
                required
                value={draft.title}
                onChange={(event) => {
                  setDuplicateDismissed(false);
                  setDraft((prev) => ({ ...prev, title: event.target.value }));
                }}
                placeholder="Nama masakan"
                className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-subtle)] px-3.5 text-base text-[var(--ink-primary)]"
              />
            </div>

            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label
                htmlFor="draft-description"
                className="text-sm font-medium text-[var(--ink-primary)]"
              >
                Deskripsi singkat (opsional)
              </label>
              <input
                id="draft-description"
                type="text"
                value={draft.description}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    description: event.target.value,
                  }))
                }
                placeholder="Ringkasan rasa atau konteks masakan"
                className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-subtle)] px-3.5 text-base text-[var(--ink-primary)]"
              />
            </div>

            {inputMode === "manual" ? (
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label
                  htmlFor="manual-source-url"
                  className="text-sm font-medium text-[var(--ink-primary)]"
                >
                  URL postingan referensi (opsional)
                </label>
                <input
                  id="manual-source-url"
                  type="url"
                  value={sourceUrl}
                  onChange={(event) => {
                    setDuplicateDismissed(false);
                    setSourceUrl(event.target.value);
                  }}
                  placeholder="https://..."
                  className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-subtle)] px-3.5 text-base text-[var(--ink-primary)]"
                />
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="draft-servings"
                className="text-sm font-medium text-[var(--ink-primary)]"
              >
                Porsi awal
              </label>
              <input
                id="draft-servings"
                type="number"
                min={1}
                max={50}
                value={draft.servings}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, servings: event.target.value }))
                }
                className="tabular-nums min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-subtle)] px-3.5 text-base text-[var(--ink-primary)]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="draft-time"
                className="text-sm font-medium text-[var(--ink-primary)]"
              >
                Estimasi waktu total (menit)
              </label>
              <input
                id="draft-time"
                type="number"
                min={0}
                max={1440}
                value={draft.totalTimeMinutes}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    totalTimeMinutes: event.target.value,
                  }))
                }
                placeholder="Contoh: 25"
                className="tabular-nums min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-subtle)] px-3.5 text-base text-[var(--ink-primary)]"
              />
            </div>
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="text-sm font-semibold text-[var(--ink-primary)]">
              Daftar bahan
            </legend>
            {draft.ingredients.map((item, index) => (
              <div
                key={item.key}
                className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 sm:grid-cols-[1.5fr_0.6fr_0.7fr_1fr_auto]"
              >
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor={`ing-name-${item.key}`}
                    className="text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    Nama bahan {index + 1}
                  </label>
                  <input
                    id={`ing-name-${item.key}`}
                    type="text"
                    value={item.name}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        ingredients: prev.ingredients.map((row) =>
                          row.key === item.key
                            ? { ...row, name: event.target.value }
                            : row,
                        ),
                      }))
                    }
                    placeholder="bawang putih"
                    className="min-h-11 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor={`ing-amount-${item.key}`}
                    className="text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    Jumlah
                  </label>
                  <input
                    id={`ing-amount-${item.key}`}
                    type="text"
                    inputMode="decimal"
                    value={item.amount}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        ingredients: prev.ingredients.map((row) =>
                          row.key === item.key
                            ? { ...row, amount: event.target.value }
                            : row,
                        ),
                      }))
                    }
                    placeholder="3"
                    className="tabular-nums min-h-11 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor={`ing-unit-${item.key}`}
                    className="text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    Satuan
                  </label>
                  <input
                    id={`ing-unit-${item.key}`}
                    type="text"
                    value={item.unit}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        ingredients: prev.ingredients.map((row) =>
                          row.key === item.key
                            ? { ...row, unit: event.target.value }
                            : row,
                        ),
                      }))
                    }
                    placeholder="siung"
                    className="min-h-11 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor={`ing-notes-${item.key}`}
                    className="text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    Catatan
                  </label>
                  <input
                    id={`ing-notes-${item.key}`}
                    type="text"
                    value={item.notes}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        ingredients: prev.ingredients.map((row) =>
                          row.key === item.key
                            ? { ...row, notes: event.target.value }
                            : row,
                        ),
                      }))
                    }
                    placeholder="cincang halus"
                    className="min-h-11 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)]"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    aria-label={`Hapus bahan ${index + 1}`}
                    disabled={draft.ingredients.length <= 1}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        ingredients: prev.ingredients.filter(
                          (row) => row.key !== item.key,
                        ),
                      }))
                    }
                    className="ds-transition inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--danger-border)] hover:text-[var(--danger)] disabled:opacity-40"
                  >
                    <IconTrash className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}

            <div>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    ingredients: [
                      ...prev.ingredients,
                      {
                        key: nextKey("ing"),
                        name: "",
                        amount: "",
                        unit: "",
                        notes: "",
                      },
                    ],
                  }))
                }
                className="ds-transition inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <IconPlus className="h-4 w-4" />
                <span>Tambah Bahan</span>
              </button>
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-3">
            <legend className="text-sm font-semibold text-[var(--ink-primary)]">
              Langkah memasak
            </legend>
            {draft.steps.map((step, index) => (
              <div
                key={step.key}
                className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 sm:grid-cols-[1fr_130px_auto]"
              >
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor={`step-text-${step.key}`}
                    className="text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    Langkah {index + 1}
                  </label>
                  <textarea
                    id={`step-text-${step.key}`}
                    rows={2}
                    value={step.instruction}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        steps: prev.steps.map((row) =>
                          row.key === step.key
                            ? { ...row, instruction: event.target.value }
                            : row,
                        ),
                      }))
                    }
                    placeholder="Tulis instruksi memasak..."
                    className="w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] p-2.5 text-sm leading-5 text-[var(--ink-primary)]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor={`step-timer-${step.key}`}
                    className="text-xs font-medium text-[var(--ink-secondary)]"
                  >
                    Timer (menit)
                  </label>
                  <input
                    id={`step-timer-${step.key}`}
                    type="text"
                    inputMode="decimal"
                    value={step.timerMinutes}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        steps: prev.steps.map((row) =>
                          row.key === step.key
                            ? { ...row, timerMinutes: event.target.value }
                            : row,
                        ),
                      }))
                    }
                    placeholder="Opsional"
                    className="tabular-nums min-h-11 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)]"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    aria-label={`Hapus langkah ${index + 1}`}
                    disabled={draft.steps.length <= 1}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        steps: prev.steps.filter((row) => row.key !== step.key),
                      }))
                    }
                    className="ds-transition inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--danger-border)] hover:text-[var(--danger)] disabled:opacity-40"
                  >
                    <IconTrash className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}

            <div>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    steps: [
                      ...prev.steps,
                      {
                        key: nextKey("step"),
                        instruction: "",
                        timerMinutes: "",
                      },
                    ],
                  }))
                }
                className="ds-transition inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <IconPlus className="h-4 w-4" />
                <span>Tambah Langkah</span>
              </button>
            </div>
          </fieldset>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="draft-tags"
              className="text-sm font-medium text-[var(--ink-primary)]"
            >
              Tag (pisahkan dengan koma)
            </label>
            <input
              id="draft-tags"
              type="text"
              value={draft.tagsText}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, tagsText: event.target.value }))
              }
              placeholder="ayam, 15menit, pedas, anak-kos"
              className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-subtle)] px-3.5 text-base text-[var(--ink-primary)]"
            />
          </div>

          {saveError ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
            >
              {saveError}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving || checkingDuplicate}
              className="ds-transition inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--accent)] px-6 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {checkingDuplicate
                ? "Mengecek kemiripan..."
                : saving
                  ? "Menyimpan ke koleksi..."
                  : duplicateDismissed
                    ? "Simpan Sebagai Resep Baru"
                    : "Simpan ke Koleksi"}
            </button>
            <Link
              href="/"
              className="ds-transition inline-flex min-h-11 items-center rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] px-5 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
            >
              Batal
            </Link>
          </div>
        </form>
      ) : null}
    </div>
  );
}
