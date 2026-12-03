import { requireStaff } from "@/lib/staff/context";
import { PageHeading } from "@/components/panel/ui";

export const metadata = { title: "Hastalar | Patientside Panel" };

export default async function PatientsPage() {
  await requireStaff();
  return (
    <div className="flex flex-col gap-4">
      <PageHeading>Hastalar</PageHeading>
      <p className="text-base text-zinc-700 dark:text-zinc-300">Yakında.</p>
    </div>
  );
}
