const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  commandFromBody,
  countActiveClaims,
  drainIssueCommands,
  handleIssueComment,
  welcomeNewIssue,
} = require("./issue-claims.js");

function fakeGitHub({ issue = {}, comments = [], activeClaims = [] } = {}) {
  const calls = [];
  let github;
  github = {
    calls,
    rest: {
      issues: {
        get: async () => ({ data: issue }),
        getLabel: async () => ({ data: {} }),
        createLabel: async (args) => { calls.push(["createLabel", args]); },
        addLabels: async (args) => { calls.push(["addLabels", args]); },
        listForRepo: async () => ({ data: activeClaims }),
        update: async (args) => {
          calls.push(["update", args]);
          Object.assign(issue, {
            assignees: args.assignees.map((login) => ({ login })),
            labels: args.labels.map((name) => ({ name })),
          });
        },
        createComment: async (args) => { calls.push(["comment", args]); },
      },
    },
    paginate: async (method, args) => {
      calls.push(method === github.rest.issues.listForRepo
        ? ["listForRepo", args]
        : ["listComments", args]);
      return method === github.rest.issues.listForRepo ? activeClaims : comments;
    },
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

function activeClaimItems(count, actor = "contributor") {
  return Array.from({ length: count }, (_, index) => ({
    number: index + 1,
    state: "open",
    assignees: [{ login: actor }],
    labels: [{ name: "claimed" }],
  }));
}

test("parses only exact issue commands", () => {
  assert.equal(commandFromBody("  /CLAIM\n"), "/claim");
  assert.equal(commandFromBody("/claim please"), null);
});

test("allows a user with 0 claims", async () => {
  const github = fakeGitHub({
    issue: { state: "open", assignees: [], labels: [{ name: "available" }] },
  });
  await handleIssueComment({ github, context: issueContext(), core: successfulCore });
  assert.equal(github.calls.some(([name]) => name === "update"), true);
});

test("allows a fourth existing claim to become a fifth claim", async () => {
  const github = fakeGitHub({
    issue: { state: "open", assignees: [], labels: [{ name: "available" }] },
    activeClaims: activeClaimItems(4),
  });
  await handleIssueComment({ github, context: issueContext(), core: successfulCore });
  const update = github.calls.find(([name]) => name === "update")[1];
  assert.deepEqual(update.assignees, ["contributor"]);
  assert.deepEqual(update.labels, ["claimed", "in-progress"]);
});

test("rejects a sixth claim for a user with 5 active claims", async () => {
  const github = fakeGitHub({
    issue: { state: "open", assignees: [], labels: [{ name: "available" }] },
    activeClaims: activeClaimItems(5),
  });
  await handleIssueComment({ github, context: issueContext(), core: successfulCore });
  assert.equal(github.calls.some(([name]) => name === "update"), false);
  const comment = github.calls.find(([name]) => name === "comment")[1].body;
  assert.match(comment, /Maximum Issue Claim Limit Reached/);
  assert.match(comment, /5 active claimed issues/);
});

test("closed and released issues no longer count; an active count is calculated from open claimed issues", async () => {
  const mixedClaims = activeClaimItems(5);
  mixedClaims[4].state = "closed";
  const github = fakeGitHub({ activeClaims: mixedClaims });
  assert.equal(await countActiveClaims(github, "srnsksyp", "integra-ai", "contributor"), 4);

  const releasedGithub = fakeGitHub({
    issue: { state: "open", assignees: [], labels: [{ name: "available" }] },
    activeClaims: activeClaimItems(4),
  });
  await handleIssueComment({
    github: releasedGithub,
    context: issueContext(),
    core: successfulCore,
  });
  assert.equal(releasedGithub.calls.some(([name]) => name === "update"), true);
});

test("claim preserves unrelated labels and reminds about the community", async () => {
  const github = fakeGitHub({
    issue: { state: "open", assignees: [], labels: [{ name: "bug" }, { name: "available" }] },
  });
  await handleIssueComment({ github, context: issueContext(), core: successfulCore });
  const update = github.calls.find(([name]) => name === "update")[1];
  assert.deepEqual(update.assignees, ["contributor"]);
  assert.deepEqual(update.labels, ["bug", "claimed", "in-progress"]);
  const successComment = github.calls.find(([name]) => name === "comment")[1].body;
  assert.match(successComment, /successfully claimed/i);
  assert.match(successComment, /chat\.whatsapp\.com\/J4DxsN4X80t4huivURaDij/);
});

test("issue already assigned to another user wins over the contributor limit", async () => {
  const github = fakeGitHub({
    issue: {
      state: "open",
      assignees: [{ login: "other" }],
      labels: [{ name: "claimed" }, { name: "in-progress" }],
    },
    activeClaims: activeClaimItems(5),
  });
  await handleIssueComment({ github, context: issueContext({ actor: "contributor" }), core: successfulCore });
  assert.equal(github.calls.some(([name]) => name === "update"), false);
  const comment = github.calls.find(([name]) => name === "comment")[1].body;
  assert.match(comment, /Issue Already Claimed!/);
  assert.match(comment, /@other/);
  assert.doesNotMatch(comment, /Maximum Issue Claim Limit/);
});

test("same user cannot receive a duplicate assignment", async () => {
  const github = fakeGitHub({
    issue: {
      state: "open",
      assignees: [{ login: "contributor" }],
      labels: [{ name: "claimed" }],
    },
  });
  await handleIssueComment({ github, context: issueContext(), core: successfulCore });
  assert.equal(github.calls.some(([name]) => name === "update"), false);
  const comment = github.calls.find(([name]) => name === "comment")[1].body;
  assert.match(comment, /Issue Already Claimed!/);
});

test("concurrent claim attempts on the same issue preserve the first assignment", async () => {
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
});

test("issue claim workflow only serializes human command comments", () => {
  const workflow = fs.readFileSync(path.join(__dirname, "../workflows/issue-claim.yml"), "utf8");
  assert.match(workflow, /const body = String\(context\.payload\.comment\.body \|\| ""\)\.trim\(\)\.toLowerCase\(\)/);
  assert.match(workflow, /const isBot = user\.type === "Bot" \|\| String\(user\.login \|\| ""\)\.endsWith\("\[bot\]"\)/);
  assert.match(workflow, /needs: detect-command/);
  assert.match(workflow, /if: needs\.detect-command\.outputs\.is_command == 'true' && github\.event\.issue\.pull_request == null/);
  assert.match(workflow, /group:\s*issue-claim-repository/);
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

test("only the current assignee may unclaim and unclaim updates labels", async () => {
  const issue = {
    state: "open",
    assignees: [{ login: "contributor" }],
    labels: [{ name: "claimed" }, { name: "in-progress" }, { name: "bug" }],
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
});

test("claim-status reports the assignee", async () => {
  const github = fakeGitHub({
    issue: {
      state: "open",
      assignees: [{ login: "contributor" }],
      labels: [{ name: "claimed" }],
    },
  });
  await handleIssueComment({
    github,
    context: issueContext({ command: "/claim-status" }),
    core: successfulCore,
  });
  assert.match(github.calls.find(([name]) => name === "comment")[1].body, /Claimed by @contributor/);
});

test("welcome comment includes instructions once and a community link", async () => {
  const context = issueContext();
  const github = fakeGitHub();
  await welcomeNewIssue({ github, context, communityInviteUrl: "https://community.example/invite" });
  const welcome = github.calls.find(([name]) => name === "comment")[1].body;
  assert.match(welcome, /https:\/\/community\.example\/invite/);
  assert.match(welcome, /contribution guidelines/i);

  const duplicate = fakeGitHub({ comments: [{ body: "<!-- integra-issue-welcome -->" }] });
  await welcomeNewIssue({ github: duplicate, context, communityInviteUrl: "" });
  assert.equal(duplicate.calls.some(([name]) => name === "comment"), false);
});

test("deduplicates command comments for the same event", async () => {
  const github = fakeGitHub({
    comments: [{ body: "<!-- integra-issue-command:123 -->" }],
    issue: { state: "open", assignees: [], labels: [] },
  });
  await handleIssueComment({ github, context: issueContext(), core: successfulCore });
  assert.equal(github.calls.some(([name]) => name === "update"), false);
  assert.equal(github.calls.some(([name]) => name === "comment"), false);
});

test("repository drain processes persistent commands that an earlier pending run could not replace", async () => {
  const calls = [];
  const issueByNumber = {
    10: { state: "open", number: 10, assignees: [], labels: [{ name: "available" }] },
    11: { state: "open", number: 11, assignees: [], labels: [{ name: "available" }] },
  };
  const github = {
    calls,
    rest: {
      issues: {
        listForRepo: async () => ({ data: [] }),
        listComments: async ({ issue_number }) => ({
          data: [{
            id: issue_number,
            body: "/claim",
            user: { login: "contributor", type: "User" },
          }],
        }),
        get: async ({ issue_number }) => ({ data: issueByNumber[issue_number] }),
        getLabel: async () => ({ data: {} }),
        createLabel: async () => {},
        update: async (args) => {
          calls.push(["update", args]);
          const issue = issueByNumber[args.issue_number];
          Object.assign(issue, {
            assignees: args.assignees.map((login) => ({ login })),
            labels: args.labels.map((name) => ({ name })),
          });
        },
        createComment: async (args) => { calls.push(["comment", args]); },
      },
    },
    paginate: async (method, args) => {
      if (method === github.rest.issues.listForRepo) {
        return [
          { number: 10, state: "open", labels: [], assignees: [] },
          { number: 11, state: "open", labels: [], assignees: [] },
        ];
      }
      if (method === github.rest.issues.listComments) {
        return [{
          id: args.issue_number,
          body: "/claim",
          user: { login: "contributor", type: "User" },
        }];
      }
      return [];
    },
  };
  await drainIssueCommands({
    github,
    context: { payload: { repository: { owner: { login: "srnsksyp" }, name: "integra-ai" } } },
    core: successfulCore,
  });
  assert.equal(github.calls.filter(([name]) => name === "update").length, 2);
  assert.deepEqual(github.calls.filter(([name]) => name === "update").map(([, args]) => args.issue_number), [10, 11]);
});

test("PR auto-close workflow and script are removed", () => {
  assert.equal(fs.existsSync(path.join(__dirname, "../workflows/pr-claim-guard.yml")), false);
  assert.equal(fs.existsSync(path.join(__dirname, "pr-claim-guard.js")), false);
  const workflowFiles = fs.readdirSync(path.join(__dirname, "../workflows"))
    .filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
    .map((name) => fs.readFileSync(path.join(__dirname, "../workflows", name), "utf8"));
  for (const text of workflowFiles) {
    assert.doesNotMatch(text, /pulls\.update|state:\s*[\"']closed[\"']/);
  }
});
