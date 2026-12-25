import { createHash } from "node:crypto";
import { z } from "zod";

export const taskStatus = z.enum(["draft", "open", "in_progress", "blocked", "completed"]);
export const taskPriority = z.enum(["low", "medium", "high"]);
export const taskInput = z.object({
  title: z.string().trim().min(1).max(240),
  description: z.string().trim().max(4000).nullable().optional(),
  status: taskStatus.default("open"),
  priority: taskPriority.default("medium"),
  dueAt: z.string().datetime({ offset: true }).nullable().optional(),
  assigneeId: z.string().nullable().optional(),
});

export const suggestionSchema = z.object({
  tasks: z.array(z.object({
    title: z.string().trim().min(1).max(240),
    description: z.string().trim().max(1000).optional(),
    priority: taskPriority.default("medium"),
  })).max(12),
});

export function sourceKey(title: string): string {
  return createHash("sha256").update(title.trim().replace(/\s+/g, " ").toLocaleLowerCase("en")).digest("hex");
}

export function summaryHash(summary: string): string {
  return createHash("sha256").update(summary).digest("hex");
}

export function canAssignToSelf(actorId: string, assigneeId: string | null | undefined): boolean {
  return assigneeId == null || actorId === assigneeId;
}

export function nextCompletion(status: z.infer<typeof taskStatus>, previous: Date | null, now: Date) {
  return status === "completed" ? previous ?? now : null;
}


export function parseExtractedTasks(raw: string) {
  const payload = suggestionSchema.parse(JSON.parse(raw));
  const seen = new Set<string>();
  return payload.tasks.filter(task => {
    const key = sourceKey(task.title);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
