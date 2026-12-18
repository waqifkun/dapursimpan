"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "dapursimpan-pwa-install-dismissed";

export function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(true);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const wasDismissed = window.localStorage.getItem(DISMISS_KEY) === "1";
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;

    if (wasDismissed || isStandalone) {
      return;
    }

    function onBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setDismissed(false);
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    };
  }, []);

  if (dismissed || !deferredPrompt) {
    return null;
  }

  async function handleInstall() {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
        setDismissed(true);
      }
    } finally {
      setInstalling(false);
    }
  }

  function handleDismiss() {
    window.localStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  }

  return (
    <section
      aria-label="Pasang aplikasi ke layar utama"
      className="mb-4 flex flex-col gap-3 rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-4 text-sm text-[var(--accent-soft-ink)] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <p className="font-bold">Pasang DapurSimpan di HP Android</p>
        <p className="mt-0.5 text-xs leading-5">
          Setelah terpasang di layar utama, ikon DapurSimpan otomatis muncul di
          menu Share TikTok, Instagram, dan YouTube.
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          disabled={installing}
          onClick={handleInstall}
          className="ds-transition inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
        >
          {installing ? "Memasang..." : "Pasang App"}
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          className="ds-transition inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
        >
          Nanti
        </button>
      </div>
    </section>
  );
}
