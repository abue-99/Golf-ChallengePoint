import { redirect } from "next/navigation";

/** Lessons and journeys now share one screen. */
export default function PlayerLessonsRedirect() {
  redirect("/player");
}
