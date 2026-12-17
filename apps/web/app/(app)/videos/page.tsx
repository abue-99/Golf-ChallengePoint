import { Suspense } from "react";
import VideosView from "@/components/videos/VideosView";

export default function VideosPage() {
  return (
    <Suspense fallback={null}>
      <VideosView />
    </Suspense>
  );
}
