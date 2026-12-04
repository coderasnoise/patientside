import type { ReactNode } from "react";
import { eyebrow } from "./ui";

// Heading block for inner pages: eyebrow, H1 and an optional intro, capped at 680px.
export function PageIntro({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex max-w-[680px] flex-col gap-4">
      <p className={eyebrow}>{kicker}</p>
      <h1 className="heading-4 text-balance text-blue-900 sm:heading-2">{title}</h1>
      {children}
    </div>
  );
}
