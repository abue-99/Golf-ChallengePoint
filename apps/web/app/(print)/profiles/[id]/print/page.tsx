import ProfilePrint from "@/components/rtk/ProfilePrint";

export const metadata = { title: "Competence profile – print" };

export default async function ProfilePrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProfilePrint id={id} />;
}
