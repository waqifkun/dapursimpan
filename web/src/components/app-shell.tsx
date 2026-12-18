"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  IconCollection,
  IconMoon,
  IconPlus,
  IconSun,
  IconUser,
  MonogramMark,
} from "@/components/icons";
import { useTheme } from "@/components/theme-provider";

interface AppShellProps {
  userEmail: string | null;
  headerBandContent?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  userEmail,
  headerBandContent,
  children,
}: AppShellProps) {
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
  const isSaveActive = pathname === "/save";
  const isLoginActive = pathname === "/login";

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-[var(--accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--accent-ink)]"
      >
        Lewati ke konten utama
      </a>

      <header className="sticky top-0 z-30 bg-[var(--header-band)] text-[var(--header-band-ink)]">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/"
            className="ds-transition inline-flex min-h-11 items-center gap-2.5 rounded-md pr-2 text-base font-bold tracking-tight text-[var(--header-band-ink)] hover:opacity-90"
          >
            <MonogramMark inverted className="h-8 w-8" />
            <span>DapurSimpan</span>
          </Link>

          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-1.5 md:flex"
          >
            <Link
              href="/"
              aria-current={isCollectionActive ? "page" : undefined}
              className={`ds-transition inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-medium ${
                isCollectionActive
                  ? "bg-white text-[#144928] font-semibold"
                  : "text-[var(--header-band-muted)] hover:bg-white/15 hover:text-[var(--header-band-ink)]"
              }`}
            >
              <IconCollection className="h-4 w-4 shrink-0" />
              <span>Koleksi</span>
            </Link>
            <Link
              href="/save"
              aria-current={isSaveActive ? "page" : undefined}
              className={`ds-transition inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-medium ${
                isSaveActive
                  ? "bg-white text-[#144928] font-semibold"
                  : "text-[var(--header-band-muted)] hover:bg-white/15 hover:text-[var(--header-band-ink)]"
              }`}
            >
              <IconPlus className="h-4 w-4 shrink-0" />
              <span>Simpan Resep</span>
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"
              }
              className="ds-transition inline-flex min-h-11 items-center gap-2 rounded-full border border-white/30 bg-white/10 px-3.5 text-sm font-medium text-[var(--header-band-ink)] hover:bg-white/20"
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

            <div className="hidden items-center gap-2 md:flex">
              {userEmail ? (
                <>
                  <span
                    className="max-w-[160px] truncate text-sm text-[var(--header-band-muted)]"
                    title={userEmail}
                  >
                    {userEmail}
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={signingOut}
                    className="ds-transition inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-white/30 bg-white/10 px-3.5 text-sm font-medium text-[var(--header-band-ink)] hover:bg-white/20 disabled:opacity-60"
                  >
                    {signingOut ? "Keluar..." : "Keluar"}
                  </button>
                </>
              ) : (
                <Link
                  href="/login"
                  aria-current={isLoginActive ? "page" : undefined}
                  className="ds-transition inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-white px-4 text-sm font-semibold text-[#144928] hover:bg-[#E6F4EA]"
                >
                  Masuk
                </Link>
              )}
            </div>
          </div>
        </div>
      </header>

      {headerBandContent ? (
        <div className="bg-[var(--header-band)] pb-10 pt-2 text-[var(--header-band-ink)]">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">{headerBandContent}</div>
        </div>
      ) : null}

      <main
        id="main-content"
        className={`mx-auto w-full max-w-5xl flex-1 pb-28 md:pb-14 ${
          headerBandContent
            ? "-mt-6 rounded-t-[28px] bg-[var(--bg-canvas)] px-4 pt-6 sm:px-6"
            : "px-4 pt-6 sm:px-6 md:pt-8"
        }`}
      >
        {children}
      </main>

      <nav
        aria-label="Navigasi bawah mobile"
        className="fixed right-0 bottom-0 left-0 z-30 rounded-t-2xl border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[0_-4px_14px_rgba(0,0,0,0.08)] md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-3 gap-1 px-3">
          <Link
            href="/"
            aria-current={isCollectionActive ? "page" : undefined}
            className={`ds-transition flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium ${
              isCollectionActive
                ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-soft-ink)]"
                : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <IconCollection className="h-5 w-5" />
            <span>Koleksi</span>
          </Link>

          <Link
            href="/save"
            aria-current={isSaveActive ? "page" : undefined}
            className={`ds-transition flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium ${
              isSaveActive
                ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-soft-ink)]"
                : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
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
              className="ds-transition flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              <IconUser className="h-5 w-5" />
              <span>Akun</span>
            </button>
          ) : (
            <Link
              href="/login"
              aria-current={isLoginActive ? "page" : undefined}
              className={`ds-transition flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium ${
                isLoginActive
                  ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-soft-ink)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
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
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-lg">
            <h2
              id="account-dialog-title"
              className="text-base font-semibold text-[var(--ink-primary)]"
            >
              Akun DapurSimpan
            </h2>
            <p className="mt-1 break-all text-sm text-[var(--ink-secondary)]">
              {userEmail}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="ds-transition inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 text-sm font-semibold text-[var(--danger)] hover:opacity-90 disabled:opacity-60"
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
                className="ds-transition inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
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
