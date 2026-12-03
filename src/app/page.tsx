import Link from "next/link";
import { Suspense, use } from "react";
import { FormMessage, linkClass } from "@/components/auth/ui";

type SearchParams = Promise<{ account?: string | string[] }>;

// Shown after /account/delete redirects here. Without searchParams (static render) nothing is shown.
function DeletedNotice({ searchParams }: { searchParams?: SearchParams }) {
  const params = searchParams ? use(searchParams) : undefined;
  if (params?.account !== "deleted") return null;
  return (
    <FormMessage kind="info">
      Your account and personal details have been deleted. Payment records are kept for accounting.
    </FormMessage>
  );
}

export default function Home({ searchParams }: { searchParams?: SearchParams }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4">
      <h1 className="text-3xl font-semibold">Patientside</h1>
      <Suspense fallback={null}>
        <DeletedNotice searchParams={searchParams} />
      </Suspense>
      <p>
        <Link href="/packages" className={linkClass}>
          View packages
        </Link>
      </p>
    </main>
  );
}
