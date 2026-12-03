import { requireStaff } from "@/lib/staff/context";
import { PageHeading } from "@/components/panel/ui";

export const metadata = { title: "Genel Bakış | Patientside Panel" };

export default async function PanelHome() {
  const staff = await requireStaff();
  return (
    <div className="flex flex-col gap-4">
      <PageHeading>Genel Bakış</PageHeading>
      <p className="text-base text-zinc-800 dark:text-zinc-200">
        Hoş geldiniz, {staff.fullName || staff.email}.
      </p>
      <p className="text-base text-zinc-700 dark:text-zinc-300">
        Soldaki menüden devam edebilirsiniz.
      </p>
    </div>
  );
}
