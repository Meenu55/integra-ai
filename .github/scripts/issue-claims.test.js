const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  commandFromBody,
  handleIssueComment,
  welcomeNewIssue,
} = require("./issue-claims.js");
const { extractLinkedIssues, verifyPullRequestClaim } = require("./pr-claim-guard.js");

function fakeGitHub({ issue = {}, comments = [] } = {}) {
  const calls = [];
  const github = {
    calls,
    rest: {
      issues: {
        get: async () => ({ data: issue }),
        getLabel: async () => ({ data: {} }),
        createLabel: async (args) => { calls.push(["createLabel", args]); },
        addLabels: async (args) => { calls.push(["addLabels", args]); },
        update: async (args) => {
          calls.push(["update", args]);
          Object.assign(issue, {
            assignees: args.assignees.map((login) => ({ login })),
            labels: args.labels.map((name) => ({ name })),
          });
        },
        createComment: async (args) => { calls.push(["comment", args]); },
      },
      pulls: {
        update: async (args) => { calls.push(["close", args]); },
      },
    },
    paginate: Object.assign(
      async (_method, args) => {
        calls.push(["listComments", args]);
        return comments;
      },
    ),
  };
  return github;
}

function issueContext({ command = "/claim", actor = "contributor", userType = "User", number = 7 } = {}) {
  return {
    payload: {
      repository: { owner: { login: "srnsksyp" }, name: "integra-ai" },
      issue: { number },
      comment: { id: 123, body: command, user: { login: actor, type: userType } },
    },
  };
}

const successfulCore = { setFailed: assert.fail };

test("parses only exact issue commands", () => {
  assert.equal(commandFromBody("  /CLAIM\n"), "/claim");
  assert.equal(commandFromBody("/claim please"), null);
});

test("claims an available issue using only issue API methods", async () => {
  const github = fakeGitHub({
    issue: { state: "open", assignees: [], labels: [{ name: "available" }] },
  });
  await handleIssueComment({ github, context: issueContext(), core: successfulCore });
  const update = github.calls.find(([name]) => name === "update")[1];
  assert.deepEqual(update.assignees, ["contributor"]);
  assert.deepEqual(update.labels, ["claimed"]);
  assert.equal(Object.hasOwn(github.rest, "activity"), false);
});

test("claim preserves unrelated labels", async () => {
  const github = fakeGitHub({
    issue: { state: "open", assignees: [], labels: [{ name: "bug" }, { name: "available" }] },
  });
  await handleIssueComment({ github, context: issueContext(), core: successfulCore });
  const update = github.calls.find(([name]) => name === "update")[1];
  assert.deepEqual(update.assignees, ["contributor"]);
  assert.deepEqual(update.labels, ["bug", "claimed"]);
  const successComment = github.calls.find(([name]) => name === "comment")[1].body;
  assert.match(successComment, /successfully claimed/i);
  assert.match(successComment, /chat\.whatsapp\.com\/J4DxsN4X80t4huivURaDij/);
});

test("concurrent claim attempts are serialized and preserve the first assignment", async () => {
  const github = fakeGitHub({
    issue: { state: "open", assignees: [], labels: [] },
  });
  let queue = Promise.resolve();
  await Promise.all(
    ["contributor", "other"].map((actor) => {
      const run = queue.then(() => handleIssueComment({
        github,
        context: issueContext({ actor }),
        core: successfulCore,
      }));
      queue = run.catch(() => {});
      return run;
    }),
  );
  assert.equal(github.calls.filter(([name]) => name === "update").length, 1);
  assert.deepEqual(github.calls.find(([name]) => name === "update")[1].assignees, ["contributor"]);
  assert.match(github.calls.filter(([name]) => name === "comment")[1][1].body, /already been claimed/);
});

test("claim workflow serializes runs by issue without cancelling the active run", () => {
  const workflow = fs.readFileSync(path.join(__dirname, "../workflows/issue-claim.yml"), "utf8");
  assert.match(workflow, /group:\s*issue-claim-\$\{\{\s*github\.event\.issue\.number\s*\}\}/);
  assert.match(workflow, /cancel-in-progress:\s*false/);
});

test("rejects claims on closed issues", async () => {
  const github = fakeGitHub({ issue: { state: "closed", assignees: [], labels: [] } });
  await handleIssueComment({ github, context: issueContext(), core: successfulCore });
  assert.equal(github.calls.some(([name]) => name === "update"), false);
});

test("ignores bot comments", async () => {
  const github = fakeGitHub();
  await handleIssueComment({
    github,
    context: issueContext({ actor: "automation[bot]", userType: "Bot" }),
    core: successfulCore,
  });
  assert.equal(github.calls.length, 0);
});

test("only the current assignee may unclaim; status reports the assignee", async () => {
  const issue = {
    state: "open",
    assignees: [{ login: "contributor" }],
    labels: [{ name: "claimed" }, { name: "bug" }],
  };
  const unauthorized = fakeGitHub({ issue });
  await handleIssueComment({
    github: unauthorized,
    context: issueContext({ command: "/unclaim", actor: "other" }),
    core: successfulCore,
  });
  assert.equal(unauthorized.calls.some(([name]) => name === "update"), false);

  const github = fakeGitHub({ issue });
  await handleIssueComment({
    github,
    context: issueContext({ command: "/unclaim" }),
    core: successfulCore,
  });
  assert.deepEqual(github.calls.find(([name]) => name === "update")[1].assignees, []);
  assert.deepEqual(github.calls.find(([name]) => name === "update")[1].labels, ["bug", "available"]);

  const statusGithub = fakeGitHub({
    issue: {
      state: "open",
      assignees: [{ login: "contributor" }],
      labels: [{ name: "claimed" }, { name: "bug" }],
    },
  });
  await handleIssueComment({
    github: statusGithub,
    context: issueContext({ command: "/claim-status" }),
    core: successfulCore,
  });
  assert.match(statusGithub.calls.find(([name]) => name === "comment")[1].body, /Claimed by @contributor/);
});

test("welcome comment includes instructions once, including configured community link", async () => {
  const context = issueContext();
  const github = fakeGitHub();
  await welcomeNewIssue({ github, context, communityInviteUrl: "https://community.example/invite" });
  const welcome = github.calls.find(([name]) => name === "comment")[1].body;
  assert.match(
    welcome,
    /https:\/\/community\.example\/invite/,
  );
  assert.match(welcome, /contribution guidelines/i);

  const duplicate = fakeGitHub({ comments: [{ body: "<!-- integra-issue-welcome -->" }] });
  await welcomeNewIssue({ github: duplicate, context, communityInviteUrl: "" });
  assert.equal(duplicate.calls.some(([name]) => name === "comment"), false);
});

test("welcome comment uses the configured Integra.AI community invite by default", async () => {
  const context = issueContext();
  const github = fakeGitHub();
  await welcomeNewIssue({ github, context });
  assert.match(
    github.calls.find(([name]) => name === "comment")[1].body,
    /https:\/\/chat\.whatsapp\.com\/J4DxsN4X80t4huivURaDij\?s=cl&p=a&iam=2/,
  );
});

test("extracts local and cross-repository closing references and deduplicates them", () => {
  assert.deepEqual(
    extractLinkedIssues("Closes #12; Fixes owner/repo#34; Resolves #12", "me", "project"),
    [
      { owner: "me", repo: "project", issue_number: 12, key: "me/project#12" },
      { owner: "owner", repo: "repo", issue_number: 34, key: "owner/repo#34" },
    ],
  );
  assert.equal(extractLinkedIssues("Closes: #12", "me", "project").length, 1);
});

function pullContext({ title = "Fixes #12", body = "", author = "contributor" } = {}) {
  return {
    payload: {
      repository: { owner: { login: "owner" }, name: "repo" },
      pull_request: { number: 8, title, body, user: { login: author } },
    },
  };
}

test("keeps a PR open when all linked issues are claimed by its author", async () => {
  const github = fakeGitHub({
    issue: { assignees: [{ login: "CONTRIBUTOR" }], labels: [{ name: "claimed" }] },
  });
  await verifyPullRequestClaim({ github, context: pullContext(), core: successfulCore });
  assert.equal(github.calls.some(([name]) => name === "close"), false);
});

test("closes and explains unclaimed or differently claimed linked issues", async () => {
  const github = fakeGitHub({
    issue: { assignees: [{ login: "other" }], labels: [{ name: "claimed" }] },
  });
  await verifyPullRequestClaim({ github, context: pullContext(), core: successfulCore });
  assert.equal(github.calls.some(([name]) => name === "close"), true);
  const rejectionComment = github.calls.find(([name]) => name === "comment")[1].body;
  assert.match(rejectionComment, /assigned to @other/);
  assert.match(rejectionComment, /chat\.whatsapp\.com\/J4DxsN4X80t4huivURaDij/);
});

test("does not close a PR without a linked issue", async () => {
  const github = fakeGitHub();
  await verifyPullRequestClaim({
    github,
    context: pullContext({ title: "A change", body: "No linked issue." }),
    core: successfulCore,
  });
  assert.equal(github.calls.length, 0);
});

test("does not close the repository owner's explicitly exempted PR", async () => {
  const github = fakeGitHub({ issue: { assignees: [], labels: [] } });
  await verifyPullRequestClaim({
    github,
    context: pullContext({ author: "owner" }),
    core: successfulCore,
  });
  assert.equal(github.calls.length, 0);
});

test("requires every linked issue to be claimed by the PR author", async () => {
  const issues = {
    "12": { assignees: [{ login: "contributor" }], labels: [{ name: "claimed" }] },
    "34": { assignees: [], labels: [] },
  };
  const github = fakeGitHub();
  github.rest.issues.get = async ({ issue_number }) => ({ data: issues[String(issue_number)] });
  await verifyPullRequestClaim({
    github,
    context: pullContext({ title: "Closes #12", body: "Also fixes owner/repo#34" }),
    core: successfulCore,
  });
  assert.equal(github.calls.some(([name]) => name === "close"), true);
});

test("fails safely on GitHub API errors without closing the PR", async () => {
  const github = fakeGitHub();
  github.rest.issues.get = async () => { throw new Error("unavailable"); };
  let failure;
  await assert.rejects(
    verifyPullRequestClaim({
      github,
      context: pullContext(),
      core: { setFailed: (message) => { failure = message; } },
    }),
    /unavailable/,
  );
  assert.match(failure, /was not closed/);
  assert.equal(github.calls.some(([name]) => name === "close"), false);
});
