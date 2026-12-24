const STAR_PAGE = "https://github.com/srnsksyp/integra-ai";
const WELCOME_MARKER = "<!-- integra-issue-welcome -->";
const EVENT_MARKER_PREFIX = "<!-- integra-issue-command:";
const CLAIM_LABEL = "claimed";
const AVAILABLE_LABEL = "available";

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

async function isStarred(owner, repo, username, fetchImpl = globalThis.fetch) {
  for (let page = 1; ; page += 1) {
    const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/stargazers?per_page=100&page=${page}`;
    const response = await fetchImpl(url, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!response.ok) {
      const error = new Error(`Could not list repository stargazers (HTTP ${response.status}).`);
      error.status = response.status;
      throw error;
    }

    const stargazers = await response.json();
    if (!Array.isArray(stargazers)) {
      throw new Error("GitHub returned an invalid stargazer list.");
    }
    if (stargazers.some((stargazer) => sameLogin(stargazer.login, username))) return true;
    if (stargazers.length < 100) return false;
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
    return `⚠️ **This issue has already been claimed!**\n\nThis issue is currently assigned to @${existing.login}.\n\nAnother contributor cannot claim an already-claimed issue.\n\nPlease explore other available issues. Thank you for your interest in contributing!`;
  }
  return "⚠️ **This issue has already been claimed!**\n\nThis issue is already assigned or marked as claimed. Please explore other available issues. Thank you for your interest in contributing!";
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

  // The workflow's per-issue concurrency lock serializes claim attempts. This
  // authoritative re-read and single update ensure a competing run sees the
  // assigned contributor instead of treating a label alone as the claim.
  const current = await getIssue(github, owner, repo, issue_number);
  if (current.state !== "open") return { kind: "closed" };
  if ((current.assignees || []).length || (current.labels || []).some(
    (label) => label.name.toLowerCase() === CLAIM_LABEL,
  )) {
    return { kind: "claimed", issue: current };
  }

  const retainedLabels = (current.labels || [])
    .map((label) => label.name)
    .filter((label) => label.toLowerCase() !== AVAILABLE_LABEL);
  retainedLabels.push(CLAIM_LABEL);

  await github.rest.issues.update({
    owner,
    repo,
    issue_number,
    assignees: [actor],
    labels: retainedLabels,
  });
  return { kind: "success" };
}

async function handleIssueComment({ github, context, core, fetchImpl = globalThis.fetch }) {
  const { comment, issue, repository } = context.payload;
  const command = commandFromBody(comment.body);
  if (!command || isBot(comment.user)) return;

  const owner = repository.owner.login;
  const repo = repository.name;
  const issue_number = issue.number;
  const actor = comment.user.login;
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

      let starred;
      try {
        starred = await isStarred(owner, repo, actor, fetchImpl);
      } catch (error) {
        if (error.status !== 403) throw error;
        await reply(
          github,
          owner,
          repo,
          issue_number,
          `❌ @${actor}, GitHub did not allow the workflow to verify repository stars. Please make sure you have starred [${owner}/${repo}](${STAR_PAGE}) and comment \`/claim\` again. If you have already starred it, ask a maintainer for help.`,
          marker,
        );
        return;
      }

      if (!starred) {
        await reply(
          github,
          owner,
          repo,
          issue_number,
          `❌ @${actor}, you must star [${owner}/${repo}](${STAR_PAGE}) before claiming an issue. Star the repository, then comment \`/claim\` again.`,
          marker,
        );
        return;
      }

      if ((current.assignees || []).length || (current.labels || []).some(
        (label) => label.name.toLowerCase() === CLAIM_LABEL,
      )) {
        await reply(github, owner, repo, issue_number, claimFailure(current, actor), marker);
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

      const community = process.env.COMMUNITY_INVITE_URL || "[COMMUNITY_INVITE_URL]";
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
        : name.toLowerCase() !== CLAIM_LABEL);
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
    const releasedMessage = remainingAssignees.length
      ? `✅ @${actor} released your assignment. The issue remains assigned to ${remainingAssignees.map((login) => `@${login}`).join(", ")}.`
      : `✅ @${actor} released this issue. It is now available to claim.`;
    await reply(github, owner, repo, issue_number, releasedMessage, marker);
  } catch (error) {
    core.setFailed(`Issue command could not be completed (issue #${issue_number}). GitHub API request failed; no success was reported.`);
    throw error;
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
    const community = communityInviteUrl || "[COMMUNITY_INVITE_URL]";
    const body = `👋 **Want to contribute?**\n\nHow to claim this issue:\n\n1. Read the complete issue description.\n2. Star the repository: [${owner}/${repo}](${STAR_PAGE}).\n3. Join our official community: ${community}\n4. Comment \`/claim\` on this issue.\n5. Wait for the bot to verify your star and assign the issue.\n\nOnly one contributor can claim an issue. Availability is checked when the claim is processed; please choose another issue if this one has already been claimed.`;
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
  handleIssueComment,
  isStarred,
  welcomeNewIssue,
};
