import { Suspense } from "react";
import RoundsView from "@/components/rounds/RoundsView";

export default function RoundsPage() {
  return (
    <Suspense fallback={null}>
      <RoundsView />
    </Suspense>
  );
}
