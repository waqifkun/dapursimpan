"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { IconEye, IconEyeOff } from "@/components/icons";
import { createClient } from "@/lib/supabase/client";

interface AuthFormProps {
  initialMode: "login" | "register";
  nextPath: string;
}

function sanitizeNextPath(nextPath: string): string {
  if (nextPath.startsWith("/") && !nextPath.startsWith("//")) {
    return nextPath;
  }
  return "/";
}

function mapAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Email atau kata sandi salah. Periksa kembali lalu coba lagi.";
  }
  if (lower.includes("email not confirmed")) {
    return "Email belum dikonfirmasi. Cek kotak masuk atau folder spam email kamu.";
  }
  if (lower.includes("user already registered")) {
    return "Email ini sudah terdaftar. Silakan pindah ke tab Masuk.";
  }
  if (lower.includes("password should be at least")) {
    return "Kata sandi minimal 6 karakter.";
  }
  if (lower.includes("rate limit")) {
    return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  }
  return message;
}

export function AuthForm({ initialMode, nextPath }: AuthFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const safeNext = sanitizeNextPath(nextPath);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setErrorMessage("Masukkan alamat email yang valid.");
      return;
    }

    if (password.length < 6) {
      setErrorMessage("Kata sandi minimal 6 karakter.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();

      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          setErrorMessage(mapAuthError(error.message));
          return;
        }

        router.push(safeNext);
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        });

        if (error) {
          setErrorMessage(mapAuthError(error.message));
          return;
        }

        if (data.session) {
          router.push(safeNext);
          router.refresh();
          return;
        }

        setInfoMessage(
          "Akun berhasil dibuat. Periksa kotak masuk email kamu untuk tautan konfirmasi, lalu kembali masuk di sini.",
        );
        setMode("login");
      }
    } catch (error) {
      console.error("Auth error:", error);
      setErrorMessage(
        "Gagal menghubungi server autentikasi. Pastikan konfigurasi Supabase sudah benar.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
      <div
        role="tablist"
        aria-label="Pilih masuk atau daftar akun"
        className="grid grid-cols-2 gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          onClick={() => {
            setMode("login");
            setErrorMessage(null);
          }}
          className={`ds-transition min-h-11 rounded-full text-sm font-semibold ${
            mode === "login"
              ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] ring-1 ring-[var(--border-control)]"
              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          }`}
        >
          Masuk
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          onClick={() => {
            setMode("register");
            setErrorMessage(null);
            setInfoMessage(null);
          }}
          className={`ds-transition min-h-11 rounded-full text-sm font-semibold ${
            mode === "register"
              ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] ring-1 ring-[var(--border-control)]"
              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          }`}
        >
          Daftar Akun
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="auth-email"
            className="text-sm font-medium text-[var(--ink-primary)]"
          >
            Email
          </label>
          <input
            id="auth-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="nama@email.com"
            className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-subtle)] px-4 text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="auth-password"
            className="text-sm font-medium text-[var(--ink-primary)]"
          >
            Kata sandi
          </label>
          <div className="relative flex items-center">
            <input
              id="auth-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              required
              minLength={6}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Minimal 6 karakter"
              className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-subtle)] pr-12 pl-4 text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
              }
              className="ds-transition absolute right-1 inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              {showPassword ? (
                <IconEyeOff className="h-4 w-4" />
              ) : (
                <IconEye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
          >
            {errorMessage}
          </div>
        ) : null}

        {infoMessage ? (
          <div
            role="status"
            className="rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-sm text-[var(--accent-soft-ink)]"
          >
            {infoMessage}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="ds-transition mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
        >
          {submitting
            ? mode === "login"
              ? "Sedang masuk..."
              : "Membuat akun..."
            : mode === "login"
              ? "Masuk ke Koleksi"
              : "Buat Akun DapurSimpan"}
        </button>
      </form>
    </div>
  );
}
