import Link from "next/link";
import { linkClass } from "@/components/auth/ui";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4">
      <h1 className="text-3xl font-semibold">Patientside</h1>
      <p>
        <Link href="/packages" className={linkClass}>
          View packages
        </Link>
      </p>
    </main>
  );
}
