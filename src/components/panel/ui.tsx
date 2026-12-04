import type { ReactNode } from "react";
import { BrandSymbol } from "@/components/site/brand";

// Panel styles. Every colour has a light and a dark value (the app follows prefers-color-scheme).
const focusRing =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-gold-400 dark:focus-visible:ring-offset-zinc-950";

export const panelInputClass = `block w-full min-h-11 rounded-xl border border-zinc-400 bg-white px-3 py-2 text-base text-zinc-900 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:hover:border-zinc-500 aria-[invalid=true]:border-red-700 dark:aria-[invalid=true]:border-red-400 ${focusRing}`;

export const panelButtonClass = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-blue-700 px-5 py-2 text-base font-semibold text-white transition-[background-color,transform] duration-300 ease-brand hover:bg-blue-800 active:scale-[0.98] disabled:opacity-60 dark:bg-gold-400 dark:text-blue-950 dark:hover:bg-gold-300 ${focusRing}`;

export const panelSecondaryButtonClass = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-zinc-400 bg-white px-5 py-2 text-base font-semibold text-zinc-900 transition-[background-color,transform] duration-300 ease-brand hover:bg-zinc-100 active:scale-[0.98] disabled:opacity-60 dark:border-zinc-600 dark:bg-transparent dark:text-zinc-100 dark:hover:border-zinc-500 dark:hover:bg-zinc-800 ${focusRing}`;

export const panelCardClass =
  "rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_1px_2px_rgb(16_44_56/0.04)] sm:p-6 dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none";

export const panelFocusRing = focusRing;

export function PageHeading({ children }: { children: ReactNode }) {
  return (
    <h1 className="heading-5 text-balance text-zinc-900 sm:heading-4 dark:text-white">{children}</h1>
  );
}

export function PanelMessage({
  kind,
  children,
}: {
  kind: "error" | "success";
  children: ReactNode;
}) {
  const isError = kind === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      className={
        isError
          ? "rounded-xl border border-red-700/40 bg-red-50 p-3 text-sm text-red-900 dark:border-red-400/40 dark:bg-red-400/10 dark:text-red-100"
          : "rounded-xl border border-green-700/40 bg-green-50 p-3 text-sm text-green-900 dark:border-green-400/40 dark:bg-green-400/10 dark:text-green-100"
      }
    >
      {children}
    </div>
  );
}

export function PanelField({
  id,
  label,
  type = "text",
  autoComplete,
  defaultValue,
  error,
  hint,
  maxLength,
  inputMode,
}: {
  id: string;
  label: string;
  type?: "text" | "email" | "password";
  autoComplete?: string;
  defaultValue?: string;
  error?: string;
  hint?: string;
  maxLength?: number;
  inputMode?: "numeric";
}) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        maxLength={maxLength}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={panelInputClass}
        {...(type === "email"
          ? { inputMode: "email", autoCapitalize: "none", spellCheck: false }
          : inputMode
            ? { inputMode }
            : {})}
      />
      {hint ? (
        <p id={hintId} className="text-sm text-zinc-700 dark:text-zinc-300">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-red-700 dark:text-red-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}

// Full screen dark frame for the panel pages that sit outside the shell (second factor, set password).
export function PanelAuthShell({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div lang="tr" className="theme-dark flex flex-1 flex-col bg-zinc-950 text-zinc-100">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-12">
        <p className="flex items-center gap-3 text-base font-semibold text-white">
          <BrandSymbol className="size-8 text-white" />
          <span>
            Patientside <span className="font-medium text-gold-400">Panel</span>
          </span>
        </p>
        <div className="flex flex-col gap-6 rounded-3xl border border-zinc-800 bg-zinc-900 p-6 shadow-[0_24px_48px_-24px_rgb(0_0_0/0.6)] sm:p-8">
          <div className="flex flex-col gap-2">
            <PageHeading>{title}</PageHeading>
            <p className="text-base text-zinc-300">{intro}</p>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
