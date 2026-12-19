import { Suspense } from "react";
import ProfilesView from "@/components/rtk/ProfilesView";
import { viewerRole } from "@/lib/viewer-role";

export const metadata = { title: "Competence profiles" };

export default async function ProfilesPage() {
  const role = await viewerRole();
  return (
    <Suspense fallback={null}>
      <ProfilesView role={role} />
    </Suspense>
  );
}
