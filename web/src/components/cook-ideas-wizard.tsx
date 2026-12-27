"use client";

import Link from "next/link";
import { useEffect, useState, type KeyboardEvent } from "react";
import { CookIdeaRecipePanel } from "@/components/cook-idea-recipe-panel";
import {
  IconArrowLeft,
  IconCheck,
  IconClock,
  IconClose,
  IconPlus,
  IconRefresh,
  IconSliders,
} from "@/components/icons";
import { RecipeCover } from "@/components/recipe-cover";
import {
  COOKING_STYLE_LABELS,
  COOKING_STYLE_OPTIONS,
  CUISINE_STYLE_LABELS,
  CUISINE_STYLE_OPTIONS,
  DIETARY_OPTIONS,
  EQUIPMENT_LABELS,
  EQUIPMENT_OPTIONS,
  EQUIPMENT_PRESETS,
  EQUIPMENT_STORAGE_KEY,
  FLAVOR_PROFILE_LABELS,
  FLAVOR_PROFILE_OPTIONS,
  MAX_TIME_OPTIONS,
  QUICK_INGREDIENT_GROUPS,
  VALID_EQUIPMENT_IDS,
  type AiCookIdea,
  type CollectionMatchItem,
  type CookingStyleId,
  type CookIdeaPreferences,
  type CuisineStyleId,
  type DietaryTagId,
  type EquipmentId,
  type FlavorProfileId,
  type MaxTimeId,
} from "@/lib/cook-ideas/options";
import { formatDurationMinutes } from "@/lib/recipes/format";
import type { ExtractedRecipe } from "@/types/database";

type WizardStep = 1 | 2 | 3 | 4;

const STEP_LABELS: ReadonlyArray<{
  step: WizardStep;
  num: string;
  shortLabel: string;
  fullLabel: string;
}> = [
  { step: 1, num: "01", shortLabel: "Selera", fullLabel: "Selera" },
  { step: 2, num: "02", shortLabel: "Alat", fullLabel: "Alat" },
  { step: 3, num: "03", shortLabel: "Bahan", fullLabel: "Bahan" },
  { step: 4, num: "04", shortLabel: "Ide", fullLabel: "Ide Menu" },
];

function toggleArrayItem<T extends string>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function normalizeIngredientLabel(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function CookIdeasWizard() {
  const [step, setStep] = useState<WizardStep>(1);
  const [maxReachedStep, setMaxReachedStep] = useState<WizardStep>(1);

  // Step 1: Selera, tekstur, gaya masakan negara
  const [cookingStyles, setCookingStyles] = useState<CookingStyleId[]>([]);
  const [flavorProfiles, setFlavorProfiles] = useState<FlavorProfileId[]>([]);
  const [cuisineStyles, setCuisineStyles] = useState<CuisineStyleId[]>([]);
  const [surpriseMode, setSurpriseMode] = useState(false);

  // Step 2: Alat masak (persisted di localStorage)
  const [equipmentLoaded, setEquipmentLoaded] = useState(false);
  const [savedEquipment, setSavedEquipment] = useState<EquipmentId[] | null>(
    null,
  );
  const [selectedEquipment, setSelectedEquipment] = useState<EquipmentId[]>([]);
  const [equipmentEditMode, setEquipmentEditMode] = useState(false);
  const [saveEquipmentAsDefault, setSaveEquipmentAsDefault] = useState(true);

  // Step 3: Bahan & pengaturan tambahan
  const [ingredients, setIngredients] = useState<string[]>([]);
  const [ingredientInput, setIngredientInput] = useState("");
  const [assumePantryBasics, setAssumePantryBasics] = useState(true);
  const [ingredientStrictness, setIngredientStrictness] = useState<
    "strict" | "flexible"
  >("strict");
  const [maxTime, setMaxTime] = useState<MaxTimeId>("any");
  const [servings, setServings] = useState(2);
  const [dietaryTags, setDietaryTags] = useState<DietaryTagId[]>([]);
  const [avoidText, setAvoidText] = useState("");

  // Step 4: Hasil hybrid
  const [loadingIdeas, setLoadingIdeas] = useState(false);
  const [ideasError, setIdeasError] = useState<string | null>(null);
  const [collectionMatches, setCollectionMatches] = useState<
    CollectionMatchItem[]
  >([]);
  const [totalCollectionCount, setTotalCollectionCount] = useState(0);
  const [aiIdeas, setAiIdeas] = useState<AiCookIdea[]>([]);
  const [shownTitles, setShownTitles] = useState<string[]>([]);

  // Resep lengkap hasil expand ide AI
  const [expandingTitle, setExpandingTitle] = useState<string | null>(null);
  const [expandError, setExpandError] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [expandedRecipes, setExpandedRecipes] = useState<
    Record<string, ExtractedRecipe>
  >({});
  const [savedRecipeIds, setSavedRecipeIds] = useState<Record<string, string>>(
    {},
  );
  const [activeIdea, setActiveIdea] = useState<AiCookIdea | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem(EQUIPMENT_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (Array.isArray(parsed)) {
            const valid = parsed.filter(
              (item): item is EquipmentId =>
                typeof item === "string" && VALID_EQUIPMENT_IDS.has(item),
            );
            if (valid.length > 0) {
              setSavedEquipment(valid);
              setSelectedEquipment(valid);
              setEquipmentEditMode(false);
              setEquipmentLoaded(true);
              return;
            }
          }
        }
      } catch {
        // Abaikan jika localStorage tidak tersedia
      }
      setEquipmentEditMode(true);
      setEquipmentLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function goToStep(next: WizardStep) {
    setStep(next);
    setMaxReachedStep((prev) => (next > prev ? next : prev));
    if (next !== 4) {
      setActiveIdea(null);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function buildPreferences(): CookIdeaPreferences {
    return {
      cookingStyles,
      flavorProfiles,
      cuisineStyles,
      surpriseMode,
      equipment: selectedEquipment,
      ingredients,
      assumePantryBasics,
      ingredientStrictness,
      maxTime,
      servings,
      dietaryTags,
      avoidText: avoidText.trim(),
    };
  }

  function handleSurpriseStep1() {
    setCookingStyles([]);
    setFlavorProfiles([]);
    setCuisineStyles([]);
    setSurpriseMode(true);
    goToStep(2);
  }

  function handleConfirmSameEquipment() {
    if (savedEquipment && savedEquipment.length > 0) {
      setSelectedEquipment(savedEquipment);
    }
    goToStep(3);
  }

  function handleOpenEquipmentEditor() {
    if (savedEquipment && savedEquipment.length > 0) {
      setSelectedEquipment(savedEquipment);
    }
    setSaveEquipmentAsDefault(true);
    setEquipmentEditMode(true);
  }

  function handleContinueFromEquipment() {
    const shouldPersist =
      !savedEquipment ||
      savedEquipment.length === 0 ||
      saveEquipmentAsDefault;

    if (shouldPersist && selectedEquipment.length > 0) {
      setSavedEquipment(selectedEquipment);
      try {
        window.localStorage.setItem(
          EQUIPMENT_STORAGE_KEY,
          JSON.stringify(selectedEquipment),
        );
      } catch {
        // Abaikan jika storage penuh atau diblokir
      }
    }

    if (savedEquipment && savedEquipment.length > 0) {
      setEquipmentEditMode(false);
    }

    goToStep(3);
  }

  function addIngredientsFromText(raw: string) {
    const parts = raw
      .split(/[,;\n]+/)
      .map(normalizeIngredientLabel)
      .filter((item) => item.length > 0 && item.length <= 60);

    if (parts.length === 0) return;

    setIngredients((prev) => {
      const existingLower = new Set(prev.map((item) => item.toLowerCase()));
      const next = [...prev];
      for (const part of parts) {
        const lower = part.toLowerCase();
        if (!existingLower.has(lower) && next.length < 30) {
          existingLower.add(lower);
          next.push(part);
        }
      }
      return next;
    });
    setIngredientInput("");
  }

  function handleIngredientKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addIngredientsFromText(ingredientInput);
    }
  }

  function toggleQuickIngredient(label: string) {
    setIngredients((prev) => {
      const lower = label.toLowerCase();
      const exists = prev.some((item) => item.toLowerCase() === lower);
      if (exists) {
        return prev.filter((item) => item.toLowerCase() !== lower);
      }
      if (prev.length >= 30) return prev;
      return [...prev, label];
    });
  }

  async function fetchSuggestions(options?: {
    skipCollection?: boolean;
    excludeTitles?: string[];
  }) {
    const skipCollection = options?.skipCollection ?? false;
    const excludeTitles = options?.excludeTitles ?? [];

    setLoadingIdeas(true);
    setIdeasError(null);
    setExpandError(null);
    setActiveIdea(null);

    try {
      const response = await fetch("/api/cook-ideas/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...buildPreferences(),
          skipCollection,
          excludeTitles,
        }),
      });

      const body = (await response.json().catch(() => null)) as {
        collectionMatches?: CollectionMatchItem[];
        aiIdeas?: AiCookIdea[];
        totalCollectionCount?: number;
        error?: string;
      } | null;

      if (!response.ok) {
        throw new Error(body?.error || "Gagal mengambil ide masakan.");
      }

      if (!skipCollection) {
        setCollectionMatches(body?.collectionMatches ?? []);
        setTotalCollectionCount(body?.totalCollectionCount ?? 0);
      }

      const nextIdeas = body?.aiIdeas ?? [];
      setAiIdeas(nextIdeas);
      setShownTitles((prev) =>
        Array.from(new Set([...prev, ...nextIdeas.map((i) => i.title)])),
      );
    } catch (err) {
      setIdeasError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mencari ide masakan.",
      );
    } finally {
      setLoadingIdeas(false);
    }
  }

  function handleSearchIdeas() {
    setShownTitles([]);
    goToStep(4);
    void fetchSuggestions({ skipCollection: false, excludeTitles: [] });
  }

  function handleMoreIdeas() {
    void fetchSuggestions({
      skipCollection: true,
      excludeTitles: shownTitles,
    });
  }

  async function handleExpandIdea(idea: AiCookIdea) {
    if (expandedRecipes[idea.title]) {
      setActiveIdea(idea);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setExpandingTitle(idea.title);
    setExpandError(null);

    try {
      const response = await fetch("/api/cook-ideas/recipe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea,
          preferences: buildPreferences(),
        }),
      });

      const body = (await response.json().catch(() => null)) as {
        recipe?: ExtractedRecipe;
        error?: string;
      } | null;

      if (!response.ok || !body?.recipe) {
        throw new Error(body?.error || "Gagal meracik resep lengkap.");
      }

      setExpandedRecipes((prev) => ({
        ...prev,
        [idea.title]: body.recipe as ExtractedRecipe,
      }));
      setActiveIdea(idea);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setExpandError({
        title: idea.title,
        message:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat meracik resep lengkap.",
      });
    } finally {
      setExpandingTitle(null);
    }
  }

  const moodSummaryParts = [
    ...cookingStyles.map((id) => COOKING_STYLE_LABELS[id]),
    ...flavorProfiles.map((id) => FLAVOR_PROFILE_LABELS[id]),
    ...cuisineStyles.map((id) => CUISINE_STYLE_LABELS[id]),
  ];

  const activeRecipe = activeIdea ? expandedRecipes[activeIdea.title] : null;

  return (
    <div className="flex flex-col gap-6">
      <nav
        aria-label="Langkah pencarian ide masak"
        className="grid grid-cols-4 border-b border-[var(--border-hairline)] sm:flex sm:items-center sm:gap-6"
      >
        {STEP_LABELS.map((item) => {
          const isCurrent = step === item.step;
          const isClickable = item.step <= maxReachedStep;

          return (
            <button
              key={item.step}
              type="button"
              disabled={!isClickable}
              aria-current={isCurrent ? "step" : undefined}
              onClick={() => goToStep(item.step)}
              className={`ds-transition -mb-px flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 border-b-2 px-1 py-2 text-center whitespace-nowrap sm:min-h-11 sm:flex-row sm:gap-1.5 sm:px-1 sm:py-0 ${
                isCurrent
                  ? "border-[var(--accent)] font-semibold text-[var(--ink-primary)]"
                  : isClickable
                    ? "border-transparent font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    : "border-transparent font-medium text-[var(--ink-secondary)] opacity-50"
              }`}
            >
              <span className="font-editorial tabular-nums text-xs italic sm:font-sans sm:text-sm sm:not-italic">
                {item.num}
              </span>
              <span className="text-xs sm:hidden">{item.shortLabel}</span>
              <span className="hidden text-sm sm:inline">{item.fullLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* STEP 1: Selera, Tekstur, Gaya Masakan */}
      {step === 1 ? (
        <section className="flex flex-col gap-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:gap-7 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
            <div className="max-w-xl">
              <h2 className="font-editorial text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
                Lagi pengin makan yang seperti apa?
              </h2>
              <p className="mt-1.5 text-sm leading-6 text-[var(--ink-secondary)]">
                Semua pilihan di bawah opsional dan boleh pilih lebih dari satu.
                Kalau benar-benar bingung, klik Bebas / Kejutan.
              </p>
            </div>

            <button
              type="button"
              onClick={handleSurpriseStep1}
              className="ds-transition inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-4 text-sm font-semibold text-[var(--spice)] hover:bg-[var(--bg-subtle)] sm:w-auto"
            >
              Bebas / Kejutan
            </button>
          </div>

          <div className="flex flex-col gap-6">
            <div>
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                Tekstur &amp; Cara Olah
              </h3>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {COOKING_STYLE_OPTIONS.map((opt) => {
                  const selected = cookingStyles.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setSurpriseMode(false);
                        setCookingStyles((prev) => toggleArrayItem(prev, opt.id));
                      }}
                      className={`ds-transition inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3.5 text-sm sm:px-4 ${
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-soft-ink)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] font-medium text-[var(--ink-primary)] hover:border-[var(--border-control)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      {selected ? <IconCheck className="h-4 w-4" /> : null}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                Profil Rasa &amp; Suasana
              </h3>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {FLAVOR_PROFILE_OPTIONS.map((opt) => {
                  const selected = flavorProfiles.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setSurpriseMode(false);
                        setFlavorProfiles((prev) =>
                          toggleArrayItem(prev, opt.id),
                        );
                      }}
                      className={`ds-transition inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3.5 text-sm sm:px-4 ${
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-soft-ink)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] font-medium text-[var(--ink-primary)] hover:border-[var(--border-control)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      {selected ? <IconCheck className="h-4 w-4" /> : null}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                Gaya Masakan Negara
              </h3>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                Bila bahan terbatas, kami adaptasikan bumbunya versi rumahan.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {CUISINE_STYLE_OPTIONS.map((opt) => {
                  const selected = cuisineStyles.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setSurpriseMode(false);
                        setCuisineStyles((prev) =>
                          toggleArrayItem(prev, opt.id),
                        );
                      }}
                      className={`ds-transition inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3.5 text-sm sm:px-4 ${
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-soft-ink)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] font-medium text-[var(--ink-primary)] hover:border-[var(--border-control)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      {selected ? <IconCheck className="h-4 w-4" /> : null}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2.5 border-t border-[var(--border-hairline)] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={handleSurpriseStep1}
              className="ds-transition inline-flex min-h-11 w-full items-center justify-center px-2 text-sm font-medium text-[var(--ink-secondary)] underline hover:text-[var(--ink-primary)] sm:w-auto"
            >
              Lewati (Bebas)
            </button>

            <button
              type="button"
              onClick={() => goToStep(2)}
              className="ds-transition inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[var(--accent)] px-6 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] sm:w-auto"
            >
              Lanjut ke Alat Masak
            </button>
          </div>
        </section>
      ) : null}

      {/* STEP 2: Alat Masak */}
      {step === 2 ? (
        <section className="flex flex-col gap-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-7">
          {!equipmentLoaded ? (
            <p className="py-6 text-sm text-[var(--ink-secondary)]">
              Memuat daftar alat masak tersimpan...
            </p>
          ) : savedEquipment && savedEquipment.length > 0 && !equipmentEditMode ? (
            <>
              <div className="flex flex-col gap-2">
                <h2 className="font-editorial text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
                  Alat masak masih sama seperti terakhir?
                </h2>
                <p className="max-w-xl text-sm leading-6 text-[var(--ink-secondary)]">
                  Kalau ada yang sedang rusak, habis gas, atau tidak tersedia
                  hari ini, kamu bisa ubah sementara tanpa menghapus pengaturan
                  bawaanmu.
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 sm:p-5">
                <p className="text-xs font-semibold tracking-wide text-[var(--ink-secondary)] uppercase">
                  Alat masak tersimpan ({savedEquipment.length})
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {savedEquipment.map((id) => (
                    <span
                      key={id}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 text-sm font-semibold text-[var(--accent-soft-ink)]"
                    >
                      <IconCheck className="h-3.5 w-3.5" />
                      <span>{EQUIPMENT_LABELS[id]}</span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={handleConfirmSameEquipment}
                  className="ds-transition inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[var(--accent)] px-6 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] sm:w-auto"
                >
                  Ya, Masih Sama · Lanjut
                </button>
                <button
                  type="button"
                  onClick={handleOpenEquipmentEditor}
                  className="ds-transition inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] sm:w-auto"
                >
                  Ubah Pilihan Alat
                </button>
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-4">
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="ds-transition inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  <IconArrowLeft className="h-4 w-4" />
                  <span>Kembali ke Selera</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2 border-b border-[var(--border-hairline)] pb-4">
                <h2 className="font-editorial text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
                  Alat masak apa yang tersedia?
                </h2>
                <p className="max-w-xl text-sm leading-6 text-[var(--ink-secondary)]">
                  Pilih yang sedang bisa dipakai hari ini supaya rekomendasi
                  resepnya sesuai dengan kondisi dapurmu.
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  {EQUIPMENT_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        setSelectedEquipment([...preset.equipment])
                      }
                      className="ds-transition inline-flex min-h-11 items-center rounded-full border border-[var(--border-control)] bg-[var(--bg-canvas)] px-4 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                    >
                      {preset.label}
                    </button>
                  ))}
                  {selectedEquipment.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setSelectedEquipment([])}
                      className="ds-transition inline-flex min-h-11 items-center px-3 text-xs font-medium text-[var(--spice)] underline hover:opacity-80"
                    >
                      Reset
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                {EQUIPMENT_OPTIONS.map((opt) => {
                  const selected = selectedEquipment.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setSelectedEquipment((prev) =>
                          toggleArrayItem(prev, opt.id),
                        )
                      }
                      className={`ds-transition flex min-h-14 min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-[13px] leading-snug sm:px-3.5 sm:text-sm ${
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-soft-ink)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] font-medium text-[var(--ink-primary)] hover:border-[var(--border-control)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      <span>{opt.label}</span>
                      {selected ? (
                        <IconCheck className="h-4 w-4 shrink-0" />
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {savedEquipment && savedEquipment.length > 0 ? (
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                  <input
                    type="checkbox"
                    checked={saveEquipmentAsDefault}
                    onChange={(event) =>
                      setSaveEquipmentAsDefault(event.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                  />
                  <span className="flex flex-col gap-0.5">
                    <span className="text-sm font-semibold text-[var(--ink-primary)]">
                      Simpan perubahan ini sebagai alat masak default saya
                    </span>
                    <span className="text-xs leading-5 text-[var(--ink-secondary)]">
                      Hapus centang jika perubahan ini hanya untuk hari ini
                      (misal alat sedang rusak sementara atau kompor habis gas).
                    </span>
                  </span>
                </label>
              ) : null}

              <div className="flex flex-col-reverse gap-2.5 border-t border-[var(--border-hairline)] pt-5 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="ds-transition inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] sm:w-auto"
                >
                  <IconArrowLeft className="h-4 w-4" />
                  <span>Kembali</span>
                </button>

                <button
                  type="button"
                  onClick={handleContinueFromEquipment}
                  className="ds-transition inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[var(--accent)] px-6 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] sm:w-auto"
                >
                  Lanjut ke Bahan
                </button>
              </div>
            </>
          )}
        </section>
      ) : null}

      {/* STEP 3: Bahan & Pengaturan Tambahan */}
      {step === 3 ? (
        <section className="flex flex-col gap-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:gap-7 sm:p-7">
          <div className="border-b border-[var(--border-hairline)] pb-4">
            <h2 className="font-editorial text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
              Bahan apa saja yang ada sekarang?
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-[var(--ink-secondary)]">
              Pilih cepat di bawah atau ketik bahan lainnya seperti jamur enoki,
              kornet, atau kulit pangsit.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <label
              htmlFor="ingredient-free-input"
              className="text-sm font-semibold text-[var(--ink-primary)]"
            >
              Tambah bahan manual
            </label>
            <div className="flex gap-2">
              <input
                id="ingredient-free-input"
                type="text"
                value={ingredientInput}
                onChange={(event) => setIngredientInput(event.target.value)}
                onKeyDown={handleIngredientKeyDown}
                placeholder="Ketik bahan lalu tekan Enter (ayam, tahu...)"
                className="min-h-11 w-full min-w-0 flex-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]"
              />
              <button
                type="button"
                onClick={() => addIngredientsFromText(ingredientInput)}
                className="ds-transition inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <IconPlus className="h-4 w-4" />
                <span>Tambah</span>
              </button>
            </div>

            {ingredients.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {ingredients.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-label={`Hapus ${item}`}
                    onClick={() =>
                      setIngredients((prev) => prev.filter((x) => x !== item))
                    }
                    className="ds-transition inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 text-xs font-semibold text-[var(--accent-soft-ink)] hover:opacity-90"
                  >
                    <span>{item}</span>
                    <IconClose className="h-3.5 w-3.5 shrink-0" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-secondary)]">
                Bahan belum diisi. Kamu tetap bisa lanjut untuk dapat ide
                rumahan sesuai selera dan alatmu.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-4">
            {QUICK_INGREDIENT_GROUPS.map((group) => (
              <div key={group.id}>
                <h3 className="text-xs font-semibold tracking-wide text-[var(--ink-secondary)] uppercase">
                  {group.label}
                </h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {group.items.map((label) => {
                    const selected = ingredients.some(
                      (item) => item.toLowerCase() === label.toLowerCase(),
                    );
                    return (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleQuickIngredient(label)}
                        className={`ds-transition inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm ${
                          selected
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-soft-ink)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] font-medium text-[var(--ink-primary)] hover:border-[var(--border-control)] hover:bg-[var(--bg-subtle)]"
                        }`}
                      >
                        {selected ? <IconCheck className="h-3.5 w-3.5" /> : null}
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
            <input
              type="checkbox"
              checked={assumePantryBasics}
              onChange={(event) => setAssumePantryBasics(event.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-[var(--ink-primary)]">
                Anggap saya punya bumbu dasar dapur
              </span>
              <span className="text-xs leading-5 text-[var(--ink-secondary)]">
                Garam, gula, minyak goreng, bawang merah, bawang putih, merica,
                kecap manis, kaldu bubuk, dan air tidak perlu ditulis satu per
                satu.
              </span>
            </span>
          </label>

          <section
            aria-labelledby="extra-options-heading"
            className="flex flex-col gap-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 sm:p-5"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
              <IconSliders className="h-4 w-4 text-[var(--spice)]" />
              <h3 id="extra-options-heading">Pengaturan Tambahan</h3>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-[var(--ink-secondary)] uppercase">
                  Mode Ketat Bahan
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    {
                      id: "strict" as const,
                      label: "Hanya bahan yang ada",
                    },
                    {
                      id: "flexible" as const,
                      label: "Boleh tambah 1–2 bahan",
                    },
                  ].map((opt) => {
                    const active = ingredientStrictness === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setIngredientStrictness(opt.id)}
                        className={`ds-transition inline-flex min-h-11 items-center justify-center rounded-lg border px-3 text-xs font-semibold ${
                          active
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-soft-ink)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--border-control)]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-[var(--ink-secondary)] uppercase">
                  Target Waktu Masak
                </span>
                <div className="flex flex-wrap gap-2">
                  {MAX_TIME_OPTIONS.map((opt) => {
                    const active = maxTime === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setMaxTime(opt.id)}
                        className={`ds-transition inline-flex min-h-11 items-center justify-center rounded-lg border px-3.5 text-xs font-semibold ${
                          active
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-soft-ink)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--border-control)]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-[var(--ink-secondary)] uppercase">
                Jumlah Porsi
              </span>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Kurangi porsi"
                    disabled={servings <= 1}
                    onClick={() => setServings((n) => Math.max(1, n - 1))}
                    className="ds-transition inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] text-base font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                  >
                    -
                  </button>
                  <span className="tabular-nums min-w-[4.5rem] text-center text-sm font-semibold text-[var(--ink-primary)]">
                    {servings} porsi
                  </span>
                  <button
                    type="button"
                    aria-label="Tambah porsi"
                    disabled={servings >= 12}
                    onClick={() => setServings((n) => Math.min(12, n + 1))}
                    className="ds-transition inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] text-base font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                  >
                    +
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {[1, 2, 4].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={servings === preset}
                      onClick={() => setServings(preset)}
                      className={`ds-transition inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border px-3 text-xs font-semibold ${
                        servings === preset
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-soft-ink)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-control)]"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <span className="text-xs font-semibold text-[var(--ink-secondary)] uppercase">
                Pantangan &amp; Bahan Dihindari
              </span>
              <div className="flex flex-wrap gap-2">
                {DIETARY_OPTIONS.map((opt) => {
                  const active = dietaryTags.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setDietaryTags((prev) => toggleArrayItem(prev, opt.id))
                      }
                      className={`ds-transition inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium ${
                        active
                          ? "border-[var(--spice)] bg-[var(--ai-bg)] font-semibold text-[var(--ai-ink)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-control)]"
                      }`}
                    >
                      {active ? <IconCheck className="h-3.5 w-3.5" /> : null}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <label htmlFor="avoid-ingredients-input" className="sr-only">
                Catatan bahan yang dihindari
              </label>
              <input
                id="avoid-ingredients-input"
                type="text"
                value={avoidText}
                onChange={(event) => setAvoidText(event.target.value)}
                placeholder="Alergi atau bahan dihindari (misal: tanpa santan, tanpa susu)"
                className="min-h-11 w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)] sm:text-sm"
              />
            </div>
          </section>

          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-xs leading-5 text-[var(--ink-secondary)]">
            <strong className="font-semibold text-[var(--ink-primary)]">
              Ringkasan:
            </strong>{" "}
            {moodSummaryParts.length > 0
              ? moodSummaryParts.join(", ")
              : "Selera bebas"}
            {" · "}
            {selectedEquipment.length > 0
              ? `${selectedEquipment.length} alat masak`
              : "Alat bebas"}
            {" · "}
            {ingredients.length > 0
              ? `${ingredients.length} bahan`
              : "Bahan bebas"}
            {" · "}
            {servings} porsi
          </div>

          <div className="flex flex-col-reverse gap-2.5 border-t border-[var(--border-hairline)] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => goToStep(2)}
              className="ds-transition inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] sm:w-auto"
            >
              <IconArrowLeft className="h-4 w-4" />
              <span>Kembali</span>
            </button>

            <button
              type="button"
              onClick={handleSearchIdeas}
              className="ds-transition inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[var(--accent)] px-6 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] sm:w-auto"
            >
              Cari Ide Masakan
            </button>
          </div>
        </section>
      ) : null}

      {/* STEP 4: Hasil Hybrid */}
      {step === 4 ? (
        activeIdea && activeRecipe ? (
          <CookIdeaRecipePanel
            recipe={activeRecipe}
            idea={activeIdea}
            savedRecipeId={savedRecipeIds[activeIdea.title] ?? null}
            onSaved={(id) =>
              setSavedRecipeIds((prev) => ({
                ...prev,
                [activeIdea.title]: id,
              }))
            }
            onBackToIdeas={() => {
              setActiveIdea(null);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ) : (
          <div className="flex flex-col gap-8">
            <section className="flex flex-col gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Pencarian aktif
                </p>
                <p className="mt-0.5 line-clamp-2 text-sm font-medium text-[var(--ink-primary)] sm:truncate">
                  {moodSummaryParts.length > 0
                    ? moodSummaryParts.join(", ")
                    : "Selera bebas"}
                  {" · "}
                  {ingredients.length > 0
                    ? ingredients.slice(0, 4).join(", ") +
                      (ingredients.length > 4
                        ? ` (+${ingredients.length - 4})`
                        : "")
                    : "Bahan fleksibel"}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                <button
                  type="button"
                  onClick={() => goToStep(3)}
                  className="ds-transition inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  Ubah Pilihan
                </button>
                <button
                  type="button"
                  disabled={loadingIdeas}
                  onClick={handleMoreIdeas}
                  className="ds-transition inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
                >
                  <IconRefresh className="h-4 w-4 shrink-0" />
                  <span>Cari 3 Ide Lain</span>
                </button>
              </div>
            </section>

            {ideasError ? (
              <div
                role="alert"
                className="flex flex-col items-start gap-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-5"
              >
                <p className="text-sm font-medium text-[var(--danger)]">
                  {ideasError}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    fetchSuggestions({
                      skipCollection: collectionMatches.length > 0,
                      excludeTitles: shownTitles,
                    })
                  }
                  className="ds-transition inline-flex min-h-11 items-center rounded-lg border border-[var(--danger-border)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--bg-subtle)]"
                >
                  Coba Lagi
                </button>
              </div>
            ) : null}

            {/* Section A: Koleksi Sendiri */}
            <section
              aria-labelledby="collection-matches-heading"
              className="flex flex-col gap-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2
                  id="collection-matches-heading"
                  className="font-editorial text-2xl font-semibold tracking-tight text-[var(--ink-primary)]"
                >
                  Cocok dari Koleksimu
                </h2>
                {totalCollectionCount > 0 ? (
                  <span className="tabular-nums text-xs text-[var(--ink-secondary)]">
                    Dicari dari {totalCollectionCount} resep tersimpan
                  </span>
                ) : null}
              </div>

              {loadingIdeas && collectionMatches.length === 0 ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {[0, 1].map((idx) => (
                    <div
                      key={idx}
                      className="h-64 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
                    />
                  ))}
                </div>
              ) : collectionMatches.length > 0 ? (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {collectionMatches.map((item) => (
                    <article
                      key={item.id}
                      className="flex flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                    >
                      <div className="relative">
                        <RecipeCover
                          title={item.title}
                          thumbnailUrl={item.thumbnail_url}
                          platformLabel={item.platform}
                          aspectClass="aspect-[16/10]"
                        />
                        <span className="tabular-nums absolute top-2.5 left-2.5 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-soft-ink)] shadow-xs">
                          {ingredients.length > 0
                            ? `${item.matchedIngredients.length}/${item.totalCoreIngredients} bahan ada`
                            : `${item.matchPercent}% cocok`}
                        </span>
                      </div>

                      <div className="flex flex-1 flex-col gap-2 p-4">
                        <h3 className="font-editorial line-clamp-2 text-lg leading-snug font-semibold text-[var(--ink-primary)]">
                          {item.title}
                        </h3>

                        <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
                          {formatDurationMinutes(item.total_time_minutes)} ·{" "}
                          {item.servings} porsi
                        </p>

                        {item.matchedReasons.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {item.matchedReasons.map((reason) => (
                              <span
                                key={reason}
                                className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]"
                              >
                                {reason}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        {ingredients.length > 0 ? (
                          <p className="text-xs leading-5 text-[var(--ink-secondary)]">
                            {item.missingIngredients.length === 0 ? (
                              <span className="font-semibold text-[var(--accent-text)]">
                                Semua bahan inti sudah tersedia.
                              </span>
                            ) : (
                              <>
                                Kurang:{" "}
                                {item.missingIngredients.slice(0, 3).join(", ")}
                                {item.missingIngredients.length > 3
                                  ? ` (+${item.missingIngredients.length - 3})`
                                  : ""}
                              </>
                            )}
                          </p>
                        ) : null}

                        <div className="mt-auto pt-3">
                          <Link
                            href={`/recipe/${item.id}`}
                            className="ds-transition inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                          >
                            Buka &amp; Masak
                          </Link>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4 text-sm text-[var(--ink-secondary)]">
                  Belum ada resep di koleksimu yang pas dengan filter ini. Lihat
                  3 ide baru racikan AI di bawah.
                </p>
              )}
            </section>

            {/* Section B: 3 Ide Baru Racikan AI */}
            <section
              aria-labelledby="ai-ideas-heading"
              className="flex flex-col gap-4 border-t border-[var(--border-hairline)] pt-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="ai-ideas-heading"
                  className="font-editorial text-2xl font-semibold tracking-tight text-[var(--ink-primary)]"
                >
                  3 Ide Baru Racikan AI
                </h2>
                <span className="rounded-md bg-[var(--ai-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--ai-ink)]">
                  Estimasi AI
                </span>
              </div>

              {loadingIdeas ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="grid grid-cols-1 gap-5 lg:grid-cols-3"
                >
                  <p className="sr-only">Sedang meracik 3 ide masakan...</p>
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="flex h-72 flex-col gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                    >
                      <div className="h-3.5 w-1/2 rounded bg-[var(--bg-subtle)]" />
                      <div className="h-6 w-4/5 rounded bg-[var(--bg-subtle)]" />
                      <div className="h-12 w-full rounded bg-[var(--bg-subtle)]" />
                      <div className="mt-auto h-11 w-full rounded-lg bg-[var(--bg-subtle)]" />
                    </div>
                  ))}
                </div>
              ) : aiIdeas.length > 0 ? (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                  {aiIdeas.map((idea) => {
                    const isExpanding = expandingTitle === idea.title;
                    const isCached = Boolean(expandedRecipes[idea.title]);
                    const cardError =
                      expandError?.title === idea.title
                        ? expandError.message
                        : null;

                    return (
                      <article
                        key={idea.title}
                        className="flex flex-col gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                      >
                        <p className="text-[11px] font-semibold tracking-wide text-[var(--spice)] uppercase">
                          {idea.cuisine_label} · {idea.style_label}
                        </p>

                        <h3 className="font-editorial text-xl leading-snug font-semibold text-[var(--ink-primary)]">
                          {idea.title}
                        </h3>

                        <p className="text-sm leading-6 text-[var(--ink-secondary)]">
                          {idea.tagline}
                        </p>

                        <p className="tabular-nums flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)]">
                          <IconClock className="h-3.5 w-3.5 text-[var(--spice)]" />
                          <span>
                            {formatDurationMinutes(idea.estimated_time_minutes)}{" "}
                            · {idea.servings} porsi · {idea.difficulty}
                          </span>
                        </p>

                        {idea.equipment_used.length > 0 ? (
                          <p className="text-xs text-[var(--ink-secondary)]">
                            Alat: {idea.equipment_used.join(", ")}
                          </p>
                        ) : null}

                        <div className="flex flex-col gap-1.5 border-t border-[var(--border-hairline)] pt-3 text-xs leading-5">
                          {idea.used_ingredients.length > 0 ? (
                            <p className="text-[var(--ink-primary)]">
                              <strong className="font-semibold">
                                Pakai bahan:
                              </strong>{" "}
                              {idea.used_ingredients.join(", ")}
                            </p>
                          ) : null}

                          {idea.pantry_ingredients.length > 0 ? (
                            <p className="text-[var(--ink-secondary)]">
                              Bumbu dasar: {idea.pantry_ingredients.join(", ")}
                            </p>
                          ) : null}

                          {idea.extra_ingredients.length > 0 ? (
                            <p className="font-medium text-[var(--spice)]">
                              Perlu tambah: {idea.extra_ingredients.join(", ")}
                            </p>
                          ) : (
                            <p className="font-semibold text-[var(--accent-text)]">
                              Semua bahan sudah tersedia.
                            </p>
                          )}
                        </div>

                        {cardError ? (
                          <p
                            role="alert"
                            className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger)]"
                          >
                            {cardError}
                          </p>
                        ) : null}

                        <div className="mt-auto pt-2">
                          <button
                            type="button"
                            disabled={expandingTitle !== null}
                            onClick={() => handleExpandIdea(idea)}
                            className="ds-transition inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
                          >
                            {isExpanding
                              ? "Menyusun Resep..."
                              : isCached
                                ? "Buka Resep Racikan"
                                : "Racik Resep Lengkap"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : !ideasError ? (
                <p className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4 text-sm text-[var(--ink-secondary)]">
                  Belum ada ide yang tampil. Klik{" "}
                  <strong className="font-semibold text-[var(--ink-primary)]">
                    Cari 3 Ide Lain
                  </strong>{" "}
                  untuk mencoba ulang.
                </p>
              ) : null}
            </section>
          </div>
        )
      ) : null}
    </div>
  );
}
