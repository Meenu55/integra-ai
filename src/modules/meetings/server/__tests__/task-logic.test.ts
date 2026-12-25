import assert from "node:assert/strict";
import test from "node:test";
import { canAssignToSelf, nextCompletion, sourceKey, summaryHash, suggestionSchema, parseExtractedTasks, taskInput, taskStatus } from "../task-logic";

test("task lifecycle supports all required states and reopening", () => {
  assert.deepEqual(taskStatus.options, ["draft", "open", "in_progress", "blocked", "completed"]);
  const completed = new Date("2026-01-02T00:00:00Z");
  assert.equal(nextCompletion("completed", completed, new Date()), completed);
  assert.equal(nextCompletion("open", completed, new Date()), null);
  assert.equal(nextCompletion("blocked", completed, new Date()), null);
});

test("cross-user assignment is denied in personal meeting mode", () => {
  assert.equal(canAssignToSelf("user-a", "user-a"), true);
  assert.equal(canAssignToSelf("user-a", null), true);
  assert.equal(canAssignToSelf("user-a", undefined), true);
  assert.equal(canAssignToSelf("user-a", "user-b"), false);
});

test("task input rejects blank titles, invalid status, and dates without timezone", () => {
  assert.equal(taskInput.safeParse({ title: "   " }).success, false);
  assert.equal(taskInput.safeParse({ title: "Review", status: "archived" }).success, false);
  assert.equal(taskInput.safeParse({ title: "Review", dueAt: "2026-01-01" }).success, false);
  assert.equal(taskInput.safeParse({ title: "Review", status: "completed", dueAt: "2026-01-01T00:00:00Z" }).success, true);
});

test("same suggestion text is idempotent regardless of casing/spacing", () => {
  assert.equal(sourceKey("Follow up on launch"), sourceKey("  FOLLOW   UP ON LAUNCH  "));
  assert.notEqual(sourceKey("Follow up on launch"), sourceKey("Review launch"));
});

test("new summary content is fingerprinted, even when suggestions repeat", () => {
  assert.equal(summaryHash("summary A"), summaryHash("summary A"));
  assert.notEqual(summaryHash("summary A"), summaryHash("summary B"));
});

test("AI payload schema validates priorities and limits candidates", () => {
  assert.equal(suggestionSchema.safeParse({ tasks: [{ title: "Follow up" }] }).success, true);
  assert.equal(suggestionSchema.safeParse({ tasks: [{ title: "Follow up", priority: "urgent" }] }).success, false);
  assert.equal(suggestionSchema.safeParse({ tasks: Array.from({ length: 13 }, () => ({ title: "Task" })) }).success, false);
});

test("generated task suggestions never imply an unverified assignee", () => {
  const result = suggestionSchema.parse({ tasks: [{ title: "Prepare report", priority: "high" }] });
  assert.equal("assigneeId" in result.tasks[0], false);
});

test("extraction rejects malformed JSON and invalid priorities", () => {
  assert.throws(() => parseExtractedTasks("{not json"));
  assert.throws(() => parseExtractedTasks('{"tasks":[{"title":"Call","priority":"critical"}]}'));
});

test("extraction filters repeated suggestions without changing original data", () => {
  const tasks = parseExtractedTasks('{"tasks":[{"title":"  Follow up ","priority":"high"},{"title":"follow UP","priority":"medium"},{"title":"Review budget"}]}');
  assert.equal(tasks.length, 2);
  assert.equal(tasks[0].title, "Follow up");
  assert.equal(tasks[1].title, "Review budget");
});
