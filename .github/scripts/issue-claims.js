const WELCOME_MARKER = "<!-- integra-issue-welcome -->";
const EVENT_MARKER_PREFIX = "<!-- integra-issue-command:";
const DEFAULT_COMMUNITY_INVITE_URL = "https://chat.whatsapp.com/J4DxsN4X80t4huivURaDij?s=cl&p=a&iam=2";
const CLAIM_LABEL = "claimed";
const AVAILABLE_LABEL = "available";
const IN_PROGRESS_LABEL = "in-progress";
const MAX_ACTIVE_CLAIMS = 5;

function commandFromBody(body) {
  const command = String(body || "").trim().toLowerCase();
  return ["/claim", "/unclaim", "/claim-status"].includes(command) ? command : null;
}

function isBot(user) {
  return user?.type === "Bot" || String(user?.login || "").endsWith("[bot]");
}

function sameLogin(left, right) {
  return String(left || "").toLowerCase() === String(right || "").toLowerCase();
}

async function getIssue(github, owner, repo, issue_number) {
  const { data } = await github.rest.issues.get({ owner, repo, issue_number });
  return data;
}

async function commentsContain(github, owner, repo, issue_number, marker) {
  const comments = await github.paginate(github.rest.issues.listComments, {
    owner,
    repo,
    issue_number,
    per_page: 100,
  });
  return comments.some((comment) => String(comment.body || "").includes(marker));
}

async function ensureLabel(github, owner, repo, name, color, description) {
  try {
    await github.rest.issues.getLabel({ owner, repo, name });
  } catch (error) {
    if (error.status !== 404) throw error;
    try {
      await github.rest.issues.createLabel({ owner, repo, name, color, description });
    } catch (createError) {
      if (createError.status !== 422) throw createError;
      await github.rest.issues.getLabel({ owner, repo, name });
    }
  }
}

async function reply(github, owner, repo, issue_number, body, marker) {
  await github.rest.issues.createComment({
    owner,
    repo,
    issue_number,
    body: `${body}\n\n${marker}`,
  });
}

function claimFailure(issue, actor) {
  const existing = (issue.assignees || []).find((assignee) => !sameLogin(assignee.login, actor));
  if (existing) {
    return `❌ **Issue Already Claimed!**\n\nSorry @${actor},\n\nThis issue has already been claimed and assigned to @${existing.login}.\n\nYou cannot claim an issue that is already assigned to another contributor.\n\nPlease explore other available issues.`;
  }
  return `❌ **Issue Already Claimed!**\n\nSorry @${actor},\n\nThis issue is already claimed and assigned to you or has an existing claim record.\n\nPlease explore other available issues.`;
}

function claimLimitFailure(actor) {
  return `⚠️ **Maximum Issue Claim Limit Reached!**\n\nHey @${actor},\n\nYou currently have **5 active claimed issues**, which is the maximum allowed per contributor.\n\nYou cannot claim additional issues until you complete or release one of your existing claimed issues.\n\nPlease:\n\n- Complete your existing assigned issues.\n- Submit your PRs and get them reviewed.\n- Release an issue if you are unable to work on it.\nOnce one of your existing claims is completed or released, you can claim another issue.\n\nThank you for contributing to Integra AI!`;
}

async function countActiveClaims(github, owner, repo, actor) {
  const issues = await github.paginate(github.rest.issues.listForRepo, {
    owner,
    repo,
    state: "open",
    assignee: actor,
    labels: CLAIM_LABEL,
    per_page: 100,
  });
  const numbers = new Set();
  for (const issue of issues) {
    if (issue.pull_request) continue;
    if (issue.state !== "open") continue;
    if (!(issue.assignees || []).some((assignee) => sameLogin(assignee.login, actor))) continue;
    if (!(issue.labels || []).some((label) =>
      String(typeof label === "string" ? label : label.name).toLowerCase() === CLAIM_LABEL
    )) continue;
    numbers.add(issue.number);
  }
  return numbers.size;
}

async function claimIssue({ github, owner, repo, issue_number, actor }) {
  await ensureLabel(
    github,
    owner,
    repo,
    CLAIM_LABEL,
    "0e8a16",
    "Issue claimed by a contributor",
  );
  await ensureLabel(
    github,
    owner,
    repo,
    IN_PROGRESS_LABEL,
    "fbca04",
    "Issue is actively being worked on",
  );

  // The workflow's repository-wide concurrency lock serializes claim attempts.
  // This authoritative re-read and single update ensure a competing run sees
  // the assigned contributor instead of treating a label alone as the claim.
  const current = await getIssue(github, owner, repo, issue_number);
  if (current.state !== "open") return { kind: "closed" };
  if ((current.assignees || []).length || (current.labels || []).some(
    (label) => label.name.toLowerCase() === CLAIM_LABEL,
  )) {
    return { kind: "claimed", issue: current };
  }

  const retainedLabels = (current.labels || [])
    .map((label) => label.name)
    .filter((label) =>
      ![AVAILABLE_LABEL, CLAIM_LABEL, IN_PROGRESS_LABEL].includes(label.toLowerCase())
    );
  retainedLabels.push(CLAIM_LABEL);
  retainedLabels.push(IN_PROGRESS_LABEL);

  await github.rest.issues.update({
    owner,
    repo,
    issue_number,
    assignees: [actor],
    labels: retainedLabels,
  });
  return { kind: "success" };
}

async function handleIssueComment({ github, context, core }) {
  const { comment, issue, repository } = context.payload;
  const command = commandFromBody(comment.body);
  if (!command || isBot(comment.user)) return;

  const owner = repository.owner.login;
  const repo = repository.name;
  const issue_number = issue.number;
  const actor = comment.user.login;
  let mutationCompleted = false;
  const marker = `${EVENT_MARKER_PREFIX}${comment.id} -->`;
  if (await commentsContain(github, owner, repo, issue_number, marker)) return;

  try {
    const current = await getIssue(github, owner, repo, issue_number);
    if (command === "/claim-status") {
      const assignee = (current.assignees || [])[0];
      const hasClaimLabel = (current.labels || []).some(
        (label) => label.name.toLowerCase() === CLAIM_LABEL,
      );
      const status = assignee
        ? `Claimed by @${assignee.login}.`
        : hasClaimLabel
          ? "Claimed, but no assignee is recorded."
          : "Available to claim.";
      await reply(
        github,
        owner,
        repo,
        issue_number,
        `📋 **Claim status:** ${status}`,
        marker,
      );
      return;
    }

    if (command === "/claim") {
      if (current.state !== "open") {
        await reply(github, owner, repo, issue_number, "❌ This issue is closed and cannot be claimed.", marker);
        return;
      }

      if ((current.assignees || []).length || (current.labels || []).some(
        (label) => label.name.toLowerCase() === CLAIM_LABEL,
      )) {
        await reply(github, owner, repo, issue_number, claimFailure(current, actor), marker);
        return;
      }

      const activeClaims = await countActiveClaims(github, owner, repo, actor);
      if (activeClaims >= MAX_ACTIVE_CLAIMS) {
        await reply(github, owner, repo, issue_number, claimLimitFailure(actor), marker);
        return;
      }

      const result = await claimIssue({ github, owner, repo, issue_number, actor });
      if (result.kind === "closed") {
        await reply(github, owner, repo, issue_number, "❌ This issue is closed and cannot be claimed.", marker);
        return;
      }
      if (result.kind === "claimed") {
        await reply(github, owner, repo, issue_number, claimFailure(result.issue, actor), marker);
        return;
      }
      mutationCompleted = true;

      const community = process.env.COMMUNITY_INVITE_URL || DEFAULT_COMMUNITY_INVITE_URL;
      await reply(
        github,
        owner,
        repo,
        issue_number,
        `🎉 **Issue successfully claimed!**\n\nCongratulations @${actor}! This issue has been assigned to you.\n\nBefore starting development:\n\n- Make sure you have joined our official community: ${community}\n- Discuss any doubts with the maintainers.\n- Follow the repository contribution guidelines.\n- Submit your PR referencing this issue.\n\nPlease maintain communication with the maintainers and submit quality contributions.`,
        marker,
      );
      return;
    }

    if (current.state !== "open") {
      await reply(github, owner, repo, issue_number, "❌ Only open issues can be unclaimed.", marker);
      return;
    }
    if (!(current.assignees || []).some((assignee) => sameLogin(assignee.login, actor))) {
      await reply(
        github,
        owner,
        repo,
        issue_number,
        `❌ @${actor}, only the current assignee can release this issue.`,
        marker,
      );
      return;
    }

    const remainingAssignees = (current.assignees || [])
      .filter((assignee) => !sameLogin(assignee.login, actor))
      .map((assignee) => assignee.login);
    const labels = (current.labels || [])
      .map((label) => label.name)
      .filter((name) => remainingAssignees.length
        ? name.toLowerCase() !== AVAILABLE_LABEL
        : ![CLAIM_LABEL, IN_PROGRESS_LABEL].includes(name.toLowerCase()));
    if (!remainingAssignees.length && !labels.some((name) => name.toLowerCase() === AVAILABLE_LABEL)) {
      labels.push(AVAILABLE_LABEL);
    }
    if (!remainingAssignees.length) {
      await ensureLabel(
        github,
        owner,
        repo,
        AVAILABLE_LABEL,
        "cfd3d7",
        "Issue is available to claim",
      );
    }
    await github.rest.issues.update({
      owner,
      repo,
      issue_number,
      assignees: remainingAssignees,
      labels,
    });
    mutationCompleted = true;
    const releasedMessage = remainingAssignees.length
      ? `✅ @${actor} released your assignment. The issue remains assigned to ${remainingAssignees.map((login) => `@${login}`).join(", ")}.`
      : `✅ @${actor} released this issue. It is now available to claim.`;
    await reply(github, owner, repo, issue_number, releasedMessage, marker);
  } catch (error) {
    try {
      await reply(
        github,
        owner,
        repo,
        issue_number,
        mutationCompleted
          ? `⚠️ @${actor}, the issue state was updated, but GitHub API confirmation failed. Please use \`/claim-status\` to verify the result.`
          : `⚠️ @${actor}, this command could not be processed because a GitHub API request failed. Please retry the command once GitHub API access is restored. No claim or release state was confirmed.`,
        marker,
      );
    } catch {
      // The workflow failure below remains the authoritative signal if GitHub
      // is unavailable and a reply cannot be posted.
    }
    core.setFailed(`Issue command could not be completed (issue #${issue_number}). GitHub API request failed; no success was reported.`);
    throw error;
  }
}

async function drainIssueCommands({ github, context, core }) {
  const owner = context.payload.repository.owner.login;
  const repo = context.payload.repository.name;
  const issues = await github.paginate(github.rest.issues.listForRepo, {
    owner,
    repo,
    state: "open",
    per_page: 100,
  });

  for (const issue of issues) {
    if (issue.pull_request) continue;
    const comments = await github.paginate(github.rest.issues.listComments, {
      owner,
      repo,
      issue_number: issue.number,
      per_page: 100,
    });
    for (const comment of comments) {
      if (!commandFromBody(comment.body) || isBot(comment.user)) continue;
      try {
        await handleIssueComment({
          github,
          context: {
            payload: {
              repository: context.payload.repository,
              issue: { number: issue.number },
              comment,
            },
          },
          core,
        });
      } catch {
        // Continue draining later comments. handleIssueComment has already
        // marked the run failed and attempted to post a retryable reply.
      }
    }
  }
}

async function welcomeNewIssue({ github, context, communityInviteUrl }) {
  const { issue, repository } = context.payload;
  const owner = repository.owner.login;
  const repo = repository.name;
  try {
    if (await commentsContain(github, owner, repo, issue.number, WELCOME_MARKER)) return;
    await ensureLabel(
      github,
      owner,
      repo,
      AVAILABLE_LABEL,
      "cfd3d7",
      "Issue is available to claim",
    );
    if (!(issue.labels || []).some((label) => label.name.toLowerCase() === AVAILABLE_LABEL)) {
      await github.rest.issues.addLabels({
        owner,
        repo,
        issue_number: issue.number,
        labels: [AVAILABLE_LABEL],
      });
    }
    const community = communityInviteUrl || DEFAULT_COMMUNITY_INVITE_URL;
    const body = `👋 **Want to contribute?**\n\nHow to claim this issue:\n\n1. Read the complete issue description.\n2. Read and follow the repository contribution guidelines.\n3. Join our official community: ${community}\n4. Comment \`/claim\` on this issue.\n5. Wait for the bot to assign the issue.\n\nOnly one contributor can claim an issue. Availability is checked when the claim is processed; please choose another issue if this one has already been claimed.`;
    await github.rest.issues.createComment({
      owner,
      repo,
      issue_number: issue.number,
      body: `${body}\n\n${WELCOME_MARKER}`,
    });
  } catch (error) {
    throw new Error(`Could not post welcome instructions on issue #${issue.number}: ${error.message}`);
  }
}

module.exports = {
  commandFromBody,
  countActiveClaims,
  drainIssueCommands,
  handleIssueComment,
  welcomeNewIssue,
};
