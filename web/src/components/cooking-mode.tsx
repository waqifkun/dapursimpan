"use client";

import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";
import {
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconClose,
} from "@/components/icons";
import { formatScaledAmount, formatTimerClock } from "@/lib/recipes/format";

interface CookingModeIngredient {
  id: string;
  name: string;
  amount: number | null;
  unit: string | null;
  notes: string | null;
}

interface CookingModeStep {
  id: string;
  step_number: number;
  instruction: string;
  timer_seconds: number | null;
}

interface CookingModeProps {
  title: string;
  baseServings: number;
  targetServings: number;
  ingredients: CookingModeIngredient[];
  steps: CookingModeStep[];
  markingCooked: boolean;
  onClose: () => void;
  onCompleteCooked: () => Promise<void>;
}

function CookingStepTimer({ seconds }: { seconds: number }) {
  const [remaining, setRemaining] = useState(seconds);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((current) => {
        if (current <= 1) {
          setRunning(false);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const finished = remaining === 0;

  return (
    <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
      <div
        aria-live="polite"
        className="tabular-nums flex items-center gap-2 text-2xl font-bold text-[var(--ink-primary)]"
      >
        <IconClock className="h-6 w-6 text-[var(--spice)]" />
        <span>{finished ? "Timer selesai" : formatTimerClock(remaining)}</span>
      </div>

      <div className="ml-auto flex items-center gap-2">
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
          className="ds-transition inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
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
            className="ds-transition inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            Reset
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function CookingMode({
  title,
  baseServings,
  targetServings,
  ingredients,
  steps,
  markingCooked,
  onClose,
  onCompleteCooked,
}: CookingModeProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [showIngredients, setShowIngredients] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const touchStartXRef = useRef<number | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const safeSteps = steps.length > 0 ? steps : [];
  const currentStep = safeSteps[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex >= safeSteps.length - 1;

  const goPrev = useCallback(() => {
    setStepIndex((idx) => Math.max(0, idx - 1));
  }, []);

  const goNext = useCallback(() => {
    setStepIndex((idx) => Math.min(safeSteps.length - 1, idx + 1));
  }, [safeSteps.length]);

  useEffect(() => {
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      } else if (event.key === "ArrowRight") {
        goNext();
      } else if (event.key === "ArrowLeft") {
        goPrev();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goNext, goPrev, onClose]);

  useEffect(() => {
    let sentinel: { release: () => Promise<void> } | null = null;
    let active = true;

    async function requestWakeLock() {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: {
            request: (type: "screen") => Promise<{ release: () => Promise<void> }>;
          };
        };
        if (!nav.wakeLock) return;
        const lock = await nav.wakeLock.request("screen");
        if (!active) {
          await lock.release();
          return;
        }
        sentinel = lock;
        setWakeLockActive(true);
      } catch {
        setWakeLockActive(false);
      }
    }

    requestWakeLock();

    return () => {
      active = false;
      if (sentinel) {
        sentinel.release().catch(() => {});
      }
    };
  }, []);

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const startX = touchStartXRef.current;
    const endX = event.changedTouches[0]?.clientX ?? null;
    touchStartXRef.current = null;
    if (startX === null || endX === null) return;

    const delta = endX - startX;
    if (delta < -60) {
      goNext();
    } else if (delta > 60) {
      goPrev();
    }
  }

  const progressPercent =
    safeSteps.length > 0 ? Math.round(((stepIndex + 1) / safeSteps.length) * 100) : 100;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cooking-mode-title"
      className="fixed inset-0 z-50 flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]"
    >
      <header className="bg-[var(--band-dark)] text-[var(--band-dark-ink)]">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <p className="tabular-nums truncate text-xs font-medium text-[var(--band-dark-muted)]">
              Mode Masak · {stepIndex + 1}/{safeSteps.length}
              {wakeLockActive ? " · Layar menyala" : ""}
            </p>
            <h2
              id="cooking-mode-title"
              className="font-editorial mt-0.5 truncate text-lg leading-snug font-semibold text-[var(--band-dark-ink)]"
            >
              {title}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-expanded={showIngredients}
              onClick={() => setShowIngredients((prev) => !prev)}
              className="ds-transition inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border border-white/25 bg-white/10 px-3.5 text-xs font-semibold text-[var(--band-dark-ink)] hover:bg-white/20"
            >
              {showIngredients ? "Tutup Bahan" : `Bahan (${ingredients.length})`}
            </button>
            <button
              ref={closeButtonRef}
              type="button"
              aria-label="Keluar dari Mode Masak"
              onClick={onClose}
              className="ds-transition inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/25 bg-white/10 text-[var(--band-dark-ink)] hover:bg-white/20"
            >
              <IconClose className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="h-1 w-full bg-white/15">
          <div
            className="h-full bg-[var(--accent)]"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>

      <div
        className="mx-auto flex w-full max-w-3xl flex-1 flex-col overflow-y-auto px-4 py-6 sm:px-6"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {showIngredients ? (
          <section
            aria-label="Daftar bahan untuk referensi cepat"
            className="mb-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5"
          >
            <p className="tabular-nums text-xs font-semibold text-[var(--ink-secondary)]">
              Takaran untuk {targetServings} porsi
            </p>
            <ul className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              {ingredients.map((item) => {
                const amount = formatScaledAmount(
                  item.amount,
                  baseServings,
                  targetServings,
                );
                const unit = item.amount !== null && item.unit ? ` ${item.unit}` : "";
                return (
                  <li
                    key={item.id}
                    className="rounded-lg bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
                  >
                    <strong className="tabular-nums font-semibold">
                      {amount}
                      {unit}
                    </strong>{" "}
                    {item.name}
                    {item.notes ? (
                      <span className="text-[var(--ink-secondary)]">
                        {" "}
                        ({item.notes})
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {currentStep ? (
          <article className="flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:my-auto sm:p-9">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
              <span className="font-editorial tabular-nums whitespace-nowrap text-2xl font-medium italic text-[var(--spice)] sm:text-3xl">
                Langkah {String(currentStep.step_number).padStart(2, "0")}
              </span>
              <span className="text-xs text-[var(--ink-secondary)]">
                Geser layar atau gunakan tombol panah
              </span>
            </div>

            <p className="mt-6 text-[clamp(1.25rem,3.4vw,1.75rem)] leading-relaxed font-medium text-[var(--ink-primary)]">
              {currentStep.instruction}
            </p>

            {currentStep.timer_seconds ? (
              <CookingStepTimer
                key={currentStep.id}
                seconds={currentStep.timer_seconds}
              />
            ) : null}
          </article>
        ) : (
          <p className="my-auto text-center text-base text-[var(--ink-secondary)]">
            Belum ada langkah memasak pada resep ini.
          </p>
        )}
      </div>

      <footer
        className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3.5 shadow-[0_-2px_10px_rgba(31,27,22,0.06)] sm:px-6"
        style={{ paddingBottom: "calc(0.875rem + env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <button
            type="button"
            disabled={isFirst}
            onClick={goPrev}
            className="ds-transition inline-flex min-h-12 items-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
          >
            <IconChevronLeft className="h-4 w-4" />
            <span>Sebelumnya</span>
          </button>

          {isLast ? (
            <button
              type="button"
              disabled={markingCooked}
              onClick={onCompleteCooked}
              className="ds-transition inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60 sm:flex-none"
            >
              <IconCheck className="h-4 w-4" />
              <span>
                {markingCooked
                  ? "Menyimpan status..."
                  : "Selesai & Tandai Sudah Dimasak"}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={goNext}
              className="ds-transition inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-6 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] sm:flex-none"
            >
              <span>Langkah Berikutnya</span>
              <IconChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
