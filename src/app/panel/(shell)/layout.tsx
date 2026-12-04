import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { PanelNav } from "@/components/panel/panel-nav";
import { roleLabel } from "@/lib/staff/access";
import { requireStaff } from "@/lib/staff/context";
import { buildMenuItems } from "@/lib/staff/menu";

export const metadata: Metadata = {
  title: "Panel | Patientside",
  robots: { index: false, follow: false },
};

async function PanelFrame({ children }: { children: ReactNode }) {
  // Second line of defence next to proxy.ts: the panel never renders for
  // anyone who is not an active staff member. The second factor is NOT checked here (so /panel/guvenlik can render
  // at aal1); every page and action calls requireStaff()/requireAdmin(), which enforce it.
  const staff = await requireStaff({ skipMfa: true });
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <PanelNav
        items={buildMenuItems(staff.role)}
        userName={staff.fullName || staff.email}
        roleLabel={roleLabel(staff.role)}
      />
      <main id="panel-main" className="min-w-0 flex-1 p-4 md:p-10">
        {children}
      </main>
    </div>
  );
}

export default function PanelLayout({ children }: { children: ReactNode }) {
  return (
    <div lang="tr" className="theme-auto flex flex-1 flex-col bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <a
        href="#panel-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-zinc-900 dark:focus:bg-zinc-900 dark:focus:text-zinc-100"
      >
        İçeriğe geç
      </a>
      <Suspense
        fallback={
          <p className="p-8 text-base text-zinc-700 dark:text-zinc-300" role="status">
            Yükleniyor...
          </p>
        }
      >
        <PanelFrame>{children}</PanelFrame>
      </Suspense>
    </div>
  );
}
