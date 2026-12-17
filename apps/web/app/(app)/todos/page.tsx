import { Suspense } from "react";
import TodosView from "@/components/todos/TodosView";

export const metadata = { title: "To-dos" };

export default function TodosPage() {
  return (
    <Suspense fallback={null}>
      <TodosView />
    </Suspense>
  );
}
