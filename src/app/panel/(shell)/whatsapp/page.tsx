import Link from "next/link";
import { Suspense } from "react";
import { PageHeading } from "@/components/panel/ui";
import { WhatsAppInbox } from "@/components/panel/whatsapp-inbox";
import { requireStaff } from "@/lib/staff/context";
import { isUuid } from "@/lib/staff/validation";

export const metadata = { title: "WhatsApp | Patientside Panel" };

async function Inbox({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireStaff({ path: "/panel/whatsapp", next: "/panel/whatsapp" });
  const raw = (await searchParams).sohbet;
  const chatId = typeof raw === "string" && isUuid(raw) ? raw : null;
  return (
    <>
      {staff.role === "admin" ? (
        <p className="text-sm">
          <Link href="/panel/whatsapp/numaralar" className="font-semibold underline">
            Numaraları yönet
          </Link>
        </p>
      ) : null}
      <WhatsAppInbox initialChatId={chatId} isAdmin={staff.role === "admin"} />
    </>
  );
}

export default function WhatsAppPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div className="flex flex-col gap-4">
      <PageHeading>WhatsApp</PageHeading>
      <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
        <Inbox searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
