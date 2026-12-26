import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { AuthForm } from "@/components/auth-form";
import { getOptionalUser } from "@/lib/supabase/get-user";

export const metadata: Metadata = {
  title: "Masuk",
};

function firstParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

async function LoginContent({
  searchParamsPromise,
}: {
  searchParamsPromise: PageProps<"/login">["searchParams"];
}) {
  const [user, params] = await Promise.all([
    getOptionalUser(),
    searchParamsPromise,
  ]);

  const nextPath = firstParam(params.next) ?? "/";
  const modeParam = firstParam(params.mode);
  const initialMode = modeParam === "register" ? "register" : "login";

  if (user) {
    redirect(
      nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/",
    );
  }

  return (
    <AppShell userEmail={null}>
      <div className="mx-auto max-w-md py-2 sm:py-8">
        <AuthForm initialMode={initialMode} nextPath={nextPath} />
      </div>
    </AppShell>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-12 text-sm text-[var(--ink-secondary)]">
          Memuat halaman masuk...
        </div>
      }
    >
      <LoginContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
