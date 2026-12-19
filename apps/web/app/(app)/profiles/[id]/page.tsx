import ProfileEditor from "@/components/rtk/ProfileEditor";

export const metadata = { title: "Competence profile" };

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProfileEditor id={id} />;
}
