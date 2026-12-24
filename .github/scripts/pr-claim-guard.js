const REJECTION_MARKER_PREFIX = "<!-- integra-pr-claim-guard:";
const DEFAULT_COMMUNITY_INVITE_URL = "https://chat.whatsapp.com/J4DxsN4X80t4huivURaDij?s=cl&p=a&iam=2";

function extractLinkedIssues(text, currentOwner, currentRepo) {
  const refs = new Map();
  const pattern = /\b(?:close(?:s|d)?|fix(?:es|ed)?|resolve(?:s|d)?)\s*:?\s*(?:(\w[\w.-]*)\/([\w.-]+))?#(\d+)\b/gi;
  for (const match of String(text || "").matchAll(pattern)) {
    const owner = match[1] || currentOwner;
    const repo = match[2] || currentRepo;
    const key = `${owner.toLowerCase()}/${repo.toLowerCase()}#${match[3]}`;
    refs.set(key, { owner, repo, issue_number: Number(match[3]), key });
  }
  return [...refs.values()];
}

function sameLogin(left, right) {
  return String(left || "").toLowerCase() === String(right || "").toLowerCase();
}

function labelNames(issue) {
  return (issue.labels || []).map((label) => typeof label === "string" ? label : label.name);
}

async function getIssue(github, owner, repo, issue_number) {
  const { data } = await github.rest.issues.get({ owner, repo, issue_number });
  return data;
}

async function hasComment(github, owner, repo, issue_number, marker) {
  const comments = await github.paginate(github.rest.issues.listComments, {
    owner,
    repo,
    issue_number,
    per_page: 100,
  });
  return comments.some((comment) => String(comment.body || "").includes(marker));
}

async function verifyPullRequestClaim({ github, context, core, communityInviteUrl, exemptUsers }) {
  const { pull_request: pullRequest, repository } = context.payload;
  const owner = repository.owner.login;
  const repo = repository.name;
  const prNumber = pullRequest.number;
  const exempt = new Set(
    [owner, ...String(exemptUsers || "").split(",")]
      .map((login) => login.trim().toLowerCase())
      .filter(Boolean),
  );
  if (exempt.has(pullRequest.user.login.toLowerCase())) return;

  const refs = extractLinkedIssues(
    `${pullRequest.title || ""}\n${pullRequest.body || ""}`,
    owner,
    repo,
  );
  if (!refs.length) return;

  let issues;
  try {
    issues = await Promise.all(
      refs.map(async (ref) => ({ ref, issue: await getIssue(github, ref.owner, ref.repo, ref.issue_number) })),
    );
  } catch (error) {
    core.setFailed(`Could not verify linked issue claims for PR #${prNumber}; the PR was not closed.`);
    throw error;
  }

  const failures = issues.filter(({ issue }) => {
    const assignedToAuthor = (issue.assignees || []).some((assignee) =>
      sameLogin(assignee.login, pullRequest.user.login),
    );
    const claimed = labelNames(issue).some((label) => label.toLowerCase() === "claimed");
    return !assignedToAuthor || !claimed;
  });
  if (!failures.length) return;

  const wrongOwner = failures.find(({ issue }) =>
    (issue.assignees || []).some((assignee) => !sameLogin(assignee.login, pullRequest.user.login)),
  );
  const otherAssignee = wrongOwner && wrongOwner.issue.assignees.find(
    (assignee) => !sameLogin(assignee.login, pullRequest.user.login),
  );
  const problemDescription = otherAssignee
    ? `The issue is assigned to @${otherAssignee.login}, not @${pullRequest.user.login}.`
    : "At least one linked issue is not claimed and assigned to you.";
  const refSummary = refs.map((ref) => `${ref.owner}/${ref.repo}#${ref.issue_number}`).join(", ");
  const marker = `${REJECTION_MARKER_PREFIX}${prNumber}:${Buffer.from(refSummary).toString("base64")} -->`;

  try {
    const alreadyCommented = await hasComment(github, owner, repo, prNumber, marker);
    await github.rest.pulls.update({ owner, repo, pull_number: prNumber, state: "closed" });
    if (!alreadyCommented) {
      const community = communityInviteUrl || DEFAULT_COMMUNITY_INVITE_URL;
      await github.rest.issues.createComment({
        owner,
        repo,
        issue_number: prNumber,
        body: `❌ **PR cannot be accepted because the issue has not been claimed by you.**\n\n${problemDescription}\n\nOur contribution process requires contributors to claim an issue before submitting a PR.\n\nPlease follow these steps:\n\n1. Find an available issue.\n2. Read and follow the repository contribution guidelines.\n3. Join our official community: ${community}\n4. Comment \`/claim\` on the issue.\n5. Wait for successful assignment.\n6. Submit your PR after claiming the issue.\n\nThank you for respecting our contribution guidelines!\n\nLinked issues checked: ${refSummary}\n\n${marker}`,
      });
    }
  } catch (error) {
    core.setFailed(`Could not enforce the claim policy on PR #${prNumber}; GitHub API request failed.`);
    throw error;
  }
}

module.exports = { extractLinkedIssues, verifyPullRequestClaim };
