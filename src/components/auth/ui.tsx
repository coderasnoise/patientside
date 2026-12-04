import type { ReactNode } from "react";

import Link from "next/link";
import { Logo } from "@/components/site/brand";

const ring =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white";

export const inputClass =
  "block w-full min-h-12 rounded-xl border border-blue-900/20 bg-white px-4 py-2 text-base text-blue-900 placeholder:text-blue-900/40 transition-colors duration-300 ease-brand hover:border-blue-900/40 focus:border-blue-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-900/10 aria-[invalid=true]:border-red-700";

export const buttonClass = `inline-flex w-full min-h-12 items-center justify-center gap-2 rounded-full bg-blue-900 px-6 py-2 text-base font-semibold text-white transition-[background-color,transform] duration-300 ease-brand hover:bg-blue-700 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 ${ring}`;

export const secondaryButtonClass = `inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-blue-900/20 bg-white px-6 py-2 text-base font-semibold text-blue-900 transition-[background-color,border-color,transform] duration-300 ease-brand hover:border-blue-900/40 hover:bg-blue-50 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 ${ring}`;

export const linkClass =
  "rounded-sm font-semibold text-blue-900 underline decoration-gold-400 decoration-2 underline-offset-4 transition-colors duration-300 ease-brand hover:text-blue-700 hover:decoration-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2";

export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="px-4 pt-6 sm:px-6">
        <Link href="/" className={`inline-flex min-h-11 items-center rounded-md ${ring}`}>
          <Logo className="h-7 w-auto" />
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
        <div className="flex flex-col gap-6 rounded-3xl border border-blue-900/10 bg-white p-6 shadow-[0_24px_48px_-32px_rgb(16_44_56/0.25)] sm:p-8">
          <h1 className="heading-5 text-balance text-blue-900">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}

export function Field({
  id,
  label,
  type,
  autoComplete,
  defaultValue,
  error,
  hint,
}: {
  id: string;
  label: string;
  type: "email" | "password" | "tel";
  autoComplete: string;
  defaultValue?: string;
  error?: string;
  hint?: string;
}) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-semibold text-blue-900">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={inputClass}
        {...(type === "email" ? { inputMode: "email", autoCapitalize: "none", spellCheck: false } : {})}
        {...(type === "tel" ? { inputMode: "tel", spellCheck: false } : {})}
      />
      {hint ? (
        <p id={hintId} className="text-sm text-zinc-700">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function FormMessage({ kind, children }: { kind: "error" | "info"; children: ReactNode }) {
  const isError = kind === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      className={
        isError
          ? "rounded-xl border border-red-700/30 bg-red-50 p-4 text-sm text-red-900"
          : "rounded-xl border border-gold-400 bg-gold-50 p-4 text-sm text-blue-900"
      }
    >
      {children}
    </div>
  );
}
