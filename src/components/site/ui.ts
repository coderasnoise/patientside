// Shared styles for the public site. Values follow the landing page design system: Tailwind type scale,
// spacing scale, the brand ease, and a visible focus ring on every control.
export const focusRing =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2 focus-visible:ring-offset-paper";

const press = "transition-[background-color,color,border-color,transform] duration-300 ease-brand active:scale-[0.98]";

export const primaryCta = `inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-blue-900 px-6 py-3 text-base font-semibold text-white hover:bg-blue-700 ${press} ${focusRing}`;

export const secondaryCta = `inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-blue-900/20 bg-white/60 px-6 py-3 text-base font-semibold text-blue-900 hover:border-blue-900/40 hover:bg-white ${press} ${focusRing}`;

export const goldCta = `inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-gold-400 px-6 py-3 text-base font-semibold text-blue-950 hover:bg-gold-300 ${press} focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-300 focus-visible:ring-offset-2 focus-visible:ring-offset-blue-900`;

export const container = "mx-auto w-full max-w-6xl px-4 sm:px-6";

export const eyebrow = "caption-3 text-gold-700";
