"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "@/trpc/client";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/trpc/routers/_app";

type Task = inferRouterOutputs<AppRouter>["tasks"]["list"][number];
type Suggestion = inferRouterOutputs<AppRouter>["tasks"]["suggestions"][number];
type State = "draft" | "open" | "in_progress" | "blocked" | "completed";
type Priority = "low" | "medium" | "high";
const states: State[] = ["draft", "open", "in_progress", "blocked", "completed"];
const priorities: Priority[] = ["low", "medium", "high"];
const inputClass = "rounded border bg-white px-2 py-1 text-sm max-w-full";
const dueInput = (value: Date | string | null) => {
  if (!value) return "";
  const d = new Date(value);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};
const dateIso = (date: string) => date ? new Date(date + "T00:00:00").toISOString() : null;

function TaskCard({ item, refresh, userId }: { item: Task; refresh: () => void; userId?: string }) {
  const trpc = useTRPC();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [description, setDescription] = useState(item.description ?? "");
  const [priority, setPriority] = useState<Priority>(item.priority);
  const [due, setDue] = useState(dueInput(item.dueAt));
  const [assignee, setAssignee] = useState(Boolean(item.assigneeId));
  const [history, setHistory] = useState(false);
  const audit = useQuery({ ...trpc.tasks.history.queryOptions({ id: item.id }), enabled: history });
  const mutation = useMutation(trpc.tasks.edit.mutationOptions({
    onSuccess: () => { refresh(); setEditing(false); },
    onError: e => toast.error(e.message),
  }));
  const remove = useMutation(trpc.tasks.remove.mutationOptions({
    onSuccess: refresh, onError: e => toast.error(e.message),
  }));
  const save = () => mutation.mutate({
    id: item.id, title, description: description || null, priority,
    dueAt: dateIso(due), assigneeId: assignee && userId ? userId : null,
  });
  return <article className="rounded-lg border p-3 space-y-2 bg-white">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <p className="font-medium break-words">{item.title}</p>
        <Link href={"/meetings/" + item.meetingId} className="text-xs underline text-muted-foreground">{item.meetingName}</Link>
      </div>
      <select aria-label={"Status for " + item.title} className={inputClass} value={item.status}
        disabled={mutation.isPending} onChange={e => mutation.mutate({ id: item.id, status: e.target.value as State })}>
        {states.map(s => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
      </select>
    </div>
    {!editing ? <>
      {item.description && <p className="text-sm whitespace-pre-wrap break-words">{item.description}</p>}
      <p className="text-xs text-muted-foreground">Priority: {item.priority} · Assignee: {item.assigneeId ? "You" : "Unassigned"} · Due: {item.dueAt ? new Date(item.dueAt).toLocaleDateString() : "Not set"}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => {
          setTitle(item.title); setDescription(item.description ?? ""); setPriority(item.priority);
          setDue(dueInput(item.dueAt)); setAssignee(Boolean(item.assigneeId)); setEditing(true);
        }}>Edit</Button>
        <Button size="sm" variant="outline" onClick={() => setHistory(!history)}>{history ? "Hide history" : "History"}</Button>
        <Button size="sm" variant="outline" disabled={mutation.isPending}
          onClick={() => mutation.mutate({ id: item.id, status: item.status === "completed" ? "open" : "completed" })}>
          {item.status === "completed" ? "Reopen" : "Complete"}
        </Button>
        <Button size="sm" variant="destructive" disabled={remove.isPending} onClick={() => {
          if (window.confirm("Delete this task?")) remove.mutate({ id: item.id });
        }}>Delete</Button>
      </div>
    </> : <div className="grid gap-2">
      <input aria-label="Task title" className={inputClass} maxLength={240} value={title} onChange={e => setTitle(e.target.value)} />
      <textarea aria-label="Task description" className={inputClass} value={description} maxLength={4000} onChange={e => setDescription(e.target.value)} />
      <label className="text-sm">Priority <select className={inputClass} value={priority} onChange={e => setPriority(e.target.value as Priority)}>
        {priorities.map(p => <option key={p} value={p}>{p}</option>)}
      </select></label>
      <label className="text-sm">Due date <input type="date" className={inputClass} value={due} onChange={e => setDue(e.target.value)} /></label>
      <label className="text-sm"><input type="checkbox" checked={assignee} onChange={e => setAssignee(e.target.checked)} /> Assign to me</label>
      <div className="flex gap-2"><Button size="sm" disabled={!title.trim() || mutation.isPending} onClick={save}>Save</Button><Button size="sm" variant="outline" onClick={() => setEditing(false)}>Cancel</Button></div>
    </div>}
    {history && <div className="border-t pt-2 text-xs space-y-1">
      {audit.isPending && <p>Loading audit history…</p>}
      {audit.isError && <p role="alert">Unable to load audit history.</p>}
      {audit.data?.length === 0 && <p>No changes recorded yet.</p>}
      {audit.data?.map(entry => <p key={entry.id}>{new Date(entry.createdAt).toLocaleString()}: {entry.field} changed from {entry.oldValue ?? "none"} to {entry.newValue ?? "none"}</p>)}
    </div>}
  </article>;
}

function SuggestionCard({ suggestion, refresh, userId }: { suggestion: Suggestion; refresh: () => void; userId?: string }) {
  const trpc = useTRPC();
  const [title, setTitle] = useState(suggestion.title);
  const [description, setDescription] = useState(suggestion.description ?? "");
  const [priority, setPriority] = useState<Priority>(suggestion.priority);
  const [due, setDue] = useState("");
  const [self, setSelf] = useState(false);
  const accept = useMutation(trpc.tasks.accept.mutationOptions({ onSuccess: refresh, onError: e => toast.error(e.message) }));
  const reject = useMutation(trpc.tasks.reject.mutationOptions({ onSuccess: refresh, onError: e => toast.error(e.message) }));
  return <article className="rounded-lg border bg-amber-50/50 p-3 space-y-2">
    <input aria-label="Suggested task title" className={inputClass + " w-full"} maxLength={240} value={title} onChange={e => setTitle(e.target.value)} />
    <textarea aria-label="Suggested description" className={inputClass + " w-full"} value={description} onChange={e => setDescription(e.target.value)} />
    <div className="flex flex-wrap gap-3">
      <label>Priority <select className={inputClass} value={priority} onChange={e => setPriority(e.target.value as Priority)}>{priorities.map(p => <option key={p}>{p}</option>)}</select></label>
      <label>Due <input type="date" className={inputClass} value={due} onChange={e => setDue(e.target.value)} /></label>
      <label><input type="checkbox" checked={self} onChange={e => setSelf(e.target.checked)} /> Assign to me</label>
    </div>
    <div className="flex gap-2">
      <Button size="sm" disabled={!title.trim() || accept.isPending || reject.isPending} onClick={() =>
        accept.mutate({ suggestionId: suggestion.id, title, description: description || null, priority, dueAt: dateIso(due), assigneeId: self && userId ? userId : null })
      }>Accept task</Button>
      <Button size="sm" variant="outline" disabled={reject.isPending || accept.isPending} onClick={() => reject.mutate({ suggestionId: suggestion.id })}>Reject</Button>
    </div>
  </article>;
}

export function MeetingTasksBoard({ meetingId }: { meetingId?: string }) {
  const trpc = useTRPC();
  const client = useQueryClient();
  const { data: session } = authClient.useSession();
  const [status, setStatus] = useState<State | "all">("all");
  const [showCompleted, setShowCompleted] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState<Priority | "all">("all");
  const [newTitle, setNewTitle] = useState("");
  const [newPriority, setNewPriority] = useState<Priority>("medium");
  const [newDue, setNewDue] = useState("");
  const taskOptions = trpc.tasks.list.queryOptions({
    meetingId, status: status === "all" ? undefined : status,
    priority: priorityFilter === "all" ? undefined : priorityFilter, showCompleted,
  });
  const taskQuery = useQuery(taskOptions);
  const suggestOptions = trpc.tasks.suggestions.queryOptions({ meetingId: meetingId ?? "" });
  const suggestions = useQuery({ ...suggestOptions, enabled: Boolean(meetingId) });
  const refresh = () => { void client.invalidateQueries({ queryKey: taskOptions.queryKey }); void client.invalidateQueries({ queryKey: suggestOptions.queryKey }); };
  const create = useMutation(trpc.tasks.create.mutationOptions({
    onSuccess: () => { setNewTitle(""); setNewDue(""); refresh(); },
    onError: e => toast.error(e.message),
  }));
  const extract = useMutation(trpc.tasks.suggestFromSummary.mutationOptions({
    onSuccess: refresh, onError: e => toast.error(e.message),
  }));
  return <section aria-label="Meeting tasks" className="rounded-lg border bg-white px-4 py-5 space-y-4">
    <div className="flex flex-wrap justify-between gap-2">
      <h2 className="text-lg font-semibold">{meetingId ? "Meeting action items" : "My action items"}</h2>
      {meetingId && <Button size="sm" variant="outline" disabled={extract.isPending} onClick={() => extract.mutate({ meetingId })}>
        {extract.isPending ? "Finding follow-ups…" : "Suggest from summary"}
      </Button>}
    </div>
    {meetingId && <div className="space-y-2">
      <h3 className="font-medium">Add task</h3>
      <div className="flex flex-wrap gap-2">
        <input aria-label="New task title" className={inputClass + " flex-1"} maxLength={240} placeholder="Follow up on…" value={newTitle} onChange={e => setNewTitle(e.target.value)} />
        <select aria-label="New task priority" className={inputClass} value={newPriority} onChange={e => setNewPriority(e.target.value as Priority)}>{priorities.map(p => <option key={p}>{p}</option>)}</select>
        <input aria-label="New task due date" type="date" className={inputClass} value={newDue} onChange={e => setNewDue(e.target.value)} />
        <Button disabled={!newTitle.trim() || create.isPending} onClick={() =>
          create.mutate({ meetingId, title: newTitle, priority: newPriority, dueAt: dateIso(newDue), status: "open", assigneeId: session?.user.id ?? null })
        }>Add task</Button>
      </div>
    </div>}
    {meetingId && suggestions.data && suggestions.data.length > 0 && <div className="space-y-2">
      <h3 className="font-medium">Uncommitted AI suggestions</h3>
      <p className="text-xs text-muted-foreground">Suggestions do not become tasks until accepted.</p>
      {suggestions.data.map(item => <SuggestionCard key={item.id} suggestion={item} refresh={refresh} userId={session?.user.id} />)}
    </div>}
    <div className="flex flex-wrap items-center gap-3">
      <label className="text-sm">Status <select className={inputClass} value={status} onChange={e => setStatus(e.target.value as State | "all")}>
        <option value="all">All active</option>{states.map(s => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
      </select></label>
      <label className="text-sm">Priority <select className={inputClass} value={priorityFilter} onChange={e => setPriorityFilter(e.target.value as Priority | "all")}>
        <option value="all">All priorities</option>{priorities.map(p => <option key={p} value={p}>{p}</option>)}
      </select></label>
      <label className="text-sm"><input type="checkbox" checked={showCompleted} onChange={e => setShowCompleted(e.target.checked)} /> Show completed</label>
    </div>
    {taskQuery.isPending && <p role="status">Loading tasks…</p>}
    {taskQuery.isError && <p role="alert">Unable to load tasks. <Button onClick={() => taskQuery.refetch()}>Retry</Button></p>}
    {taskQuery.data?.length === 0 && <p className="text-sm text-muted-foreground">No tasks match these filters.</p>}
    <div className="grid gap-3">{taskQuery.data?.map(item => <TaskCard key={item.id} item={item} refresh={refresh} userId={session?.user.id} />)}</div>
  </section>;
}
