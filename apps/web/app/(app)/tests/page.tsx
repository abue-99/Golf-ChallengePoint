import { Suspense } from "react";
import TestsView from "@/components/rtk/TestsView";
import { viewerRole } from "@/lib/viewer-role";

export const metadata = { title: "Tests" };

export default async function TestsPage() {
  const role = await viewerRole();
  return (
    <Suspense fallback={null}>
      <TestsView role={role} />
    </Suspense>
  );
}
