import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { MeetingTasksBoard } from "@/modules/meetings/ui/components/meeting-tasks-board";

export default async function TasksPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  return <div className="flex-1 p-4 md:p-8 overflow-auto"><MeetingTasksBoard /></div>;
}
