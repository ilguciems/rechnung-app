import { redirect } from "next/navigation";
import { Suspense } from "react";
import { StatisticsSection } from "@/app/components";
import { getAuthData } from "@/lib/get-auth-data";

export default async function StatisticsPage() {
  const session = await getAuthData();

  if (!session) {
    redirect("/sign-in");
  }

  if (session.org?.role !== "admin") {
    redirect("/");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      <Suspense fallback={null}>
        <StatisticsSection />
      </Suspense>
    </div>
  );
}
