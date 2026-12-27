"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  IconCollection,
  IconMoon,
  IconPlus,
  IconPot,
  IconSun,
  IconUser,
  MonogramMark,
} from "@/components/icons";
import { useTheme } from "@/components/theme-provider";

interface AppShellProps {
  userEmail: string | null;
  children: ReactNode;
}

export function AppShell({ userEmail, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [accountOpen, setAccountOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const closeDialogRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!accountOpen) return;

    closeDialogRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setAccountOpen(false);
        accountTriggerRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [accountOpen]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/signout", { method: "POST" });
      setAccountOpen(false);
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const isCollectionActive = pathname === "/" || pathname.startsWith("/recipe/");
  const isCookIdeasActive = pathname === "/masak-apa";
  const isSaveActive = pathname === "/save";
  const isLoginActive = pathname === "/login";

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[var(--accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--accent-ink)]"
      >
        Lewati ke konten utama
      </a>

      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-6 lg:gap-8">
            <Link
              href="/"
              className="ds-transition inline-flex min-h-11 items-center gap-2.5 rounded-lg pr-1 hover:opacity-85"
            >
              <MonogramMark className="h-9 w-9" />
              <span className="font-editorial text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
                DapurSimpan
              </span>
            </Link>

            <nav
              aria-label="Navigasi utama"
              className="hidden h-16 items-stretch gap-6 md:flex"
            >
              <Link
                href="/"
                aria-current={isCollectionActive ? "page" : undefined}
                className={`ds-transition inline-flex items-center border-b-2 px-1 text-sm whitespace-nowrap ${
                  isCollectionActive
                    ? "border-[var(--accent)] font-semibold text-[var(--ink-primary)]"
                    : "border-transparent font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Koleksi
              </Link>
              <Link
                href="/masak-apa"
                aria-current={isCookIdeasActive ? "page" : undefined}
                className={`ds-transition inline-flex items-center border-b-2 px-1 text-sm whitespace-nowrap ${
                  isCookIdeasActive
                    ? "border-[var(--accent)] font-semibold text-[var(--ink-primary)]"
                    : "border-transparent font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Masak Apa?
              </Link>
              <Link
                href="/save"
                aria-current={isSaveActive ? "page" : undefined}
                className={`ds-transition inline-flex items-center border-b-2 px-1 text-sm whitespace-nowrap ${
                  isSaveActive
                    ? "border-[var(--accent)] font-semibold text-[var(--ink-primary)]"
                    : "border-transparent font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Simpan Resep
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"
              }
              className="ds-transition inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-transparent px-3 text-sm font-medium text-[var(--ink-secondary)] hover:border-[var(--border-hairline)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
            >
              {theme === "dark" ? (
                <>
                  <IconSun className="h-4 w-4" />
                  <span className="hidden sm:inline">Terang</span>
                </>
              ) : (
                <>
                  <IconMoon className="h-4 w-4" />
                  <span className="hidden sm:inline">Gelap</span>
                </>
              )}
            </button>

            <div className="hidden items-center gap-2.5 md:flex">
              {userEmail ? (
                <>
                  <span
                    className="hidden max-w-[165px] truncate text-xs font-medium text-[var(--ink-secondary)] lg:inline"
                    title={userEmail}
                  >
                    {userEmail}
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={signingOut}
                    className="ds-transition inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-60"
                  >
                    {signingOut ? "Keluar..." : "Keluar"}
                  </button>
                </>
              ) : (
                <Link
                  href="/login"
                  aria-current={isLoginActive ? "page" : undefined}
                  className="ds-transition inline-flex min-h-11 items-center whitespace-nowrap rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
                >
                  Masuk
                </Link>
              )}
            </div>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-28 sm:px-6 md:pt-9 md:pb-16"
      >
        {children}
      </main>

      <nav
        aria-label="Navigasi bawah mobile"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[0_-4px_18px_rgba(31,27,22,0.06)] md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-4 px-1">
          <Link
            href="/"
            aria-current={isCollectionActive ? "page" : undefined}
            className={`ds-transition relative flex min-h-11 flex-col items-center justify-center gap-1 text-[11px] whitespace-nowrap sm:text-xs ${
              isCollectionActive
                ? "font-semibold text-[var(--accent-text)]"
                : "font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            {isCollectionActive ? (
              <span
                aria-hidden="true"
                className="absolute top-0 right-3 left-3 h-0.5 bg-[var(--accent)]"
              />
            ) : null}
            <IconCollection className="h-5 w-5" />
            <span>Koleksi</span>
          </Link>

          <Link
            href="/masak-apa"
            aria-current={isCookIdeasActive ? "page" : undefined}
            className={`ds-transition relative flex min-h-11 flex-col items-center justify-center gap-1 text-[11px] whitespace-nowrap sm:text-xs ${
              isCookIdeasActive
                ? "font-semibold text-[var(--accent-text)]"
                : "font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            {isCookIdeasActive ? (
              <span
                aria-hidden="true"
                className="absolute top-0 right-3 left-3 h-0.5 bg-[var(--accent)]"
              />
            ) : null}
            <IconPot className="h-5 w-5" />
            <span>Masak Apa</span>
          </Link>

          <Link
            href="/save"
            aria-current={isSaveActive ? "page" : undefined}
            className={`ds-transition relative flex min-h-11 flex-col items-center justify-center gap-1 text-[11px] whitespace-nowrap sm:text-xs ${
              isSaveActive
                ? "font-semibold text-[var(--accent-text)]"
                : "font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            {isSaveActive ? (
              <span
                aria-hidden="true"
                className="absolute top-0 right-3 left-3 h-0.5 bg-[var(--accent)]"
              />
            ) : null}
            <IconPlus className="h-5 w-5" />
            <span>Simpan</span>
          </Link>

          {userEmail ? (
            <button
              ref={accountTriggerRef}
              type="button"
              onClick={() => setAccountOpen(true)}
              aria-expanded={accountOpen}
              aria-haspopup="dialog"
              className="ds-transition flex min-h-11 flex-col items-center justify-center gap-1 text-[11px] font-medium whitespace-nowrap text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] sm:text-xs"
            >
              <IconUser className="h-5 w-5" />
              <span>Akun</span>
            </button>
          ) : (
            <Link
              href="/login"
              aria-current={isLoginActive ? "page" : undefined}
              className={`ds-transition relative flex min-h-11 flex-col items-center justify-center gap-1 text-[11px] whitespace-nowrap sm:text-xs ${
                isLoginActive
                  ? "font-semibold text-[var(--accent-text)]"
                  : "font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {isLoginActive ? (
                <span
                  aria-hidden="true"
                  className="absolute top-0 right-3 left-3 h-0.5 bg-[var(--accent)]"
                />
              ) : null}
              <IconUser className="h-5 w-5" />
              <span>Masuk</span>
            </Link>
          )}
        </div>
      </nav>

      {accountOpen && userEmail ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-dialog-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setAccountOpen(false);
              accountTriggerRef.current?.focus();
            }
          }}
        >
          <div className="w-full max-w-sm rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-lg">
            <h2
              id="account-dialog-title"
              className="font-editorial text-lg font-semibold text-[var(--ink-primary)]"
            >
              Akun DapurSimpan
            </h2>
            <p className="mt-1 break-all text-sm text-[var(--ink-secondary)]">
              {userEmail}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="ds-transition inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 text-sm font-semibold text-[var(--danger)] hover:opacity-90 disabled:opacity-60"
              >
                {signingOut ? "Sedang keluar..." : "Keluar dari akun"}
              </button>
              <button
                ref={closeDialogRef}
                type="button"
                onClick={() => {
                  setAccountOpen(false);
                  accountTriggerRef.current?.focus();
                }}
                className="ds-transition inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
