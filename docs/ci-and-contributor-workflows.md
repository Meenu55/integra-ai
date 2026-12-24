# GitHub Actions and Contributor Workflows

This guide explains the repository automation that runs when issues and pull requests are opened or updated. The workflow files in `.github/workflows/` are the source of truth; if this guide and the YAML ever differ, follow the current workflow implementation.

## 1. Claim an issue before opening a pull request

The `Issue Claim Automation` workflow (`.github/workflows/issue-claim.yml`) handles two events:

- **Issue opened:** posts instructions explaining how to claim the issue.
- **Issue comment created:** checks comments on issues (not pull requests) for a claim command.

To request an assignment:

1. Check that the issue is open and has no assignee.
2. Read the issue and make sure you can take responsibility for the requested work.
3. Add a comment containing only `/claim`. The command is case-insensitive and may have surrounding whitespace; other text in the comment means it is not treated as a claim.
4. Wait for the bot's confirmation before starting work.

The workflow ignores bot accounts. It checks that the issue is still open and unassigned, then counts the contributor's other open assigned issues. The limit is **5 open assigned issues**. If the contributor already has five, the claim is rejected. Otherwise, the workflow assigns the issue to the commenter and posts the updated workload. Claims are serialized to reduce race conditions; the first valid claim is the one that can be assigned.

A claim is not a substitute for maintainer review or communication. Keep the issue updated, work within its agreed scope, and ask maintainers if requirements are unclear.

## 2. Prepare the pull request description

Use [`.github/PULL_REQUEST_TEMPLATE.md`](../.github/PULL_REQUEST_TEMPLATE.md) for every PR. Complete these sections:

- **Summary:** what changed.
- **Related issue:** link the issue using a supported closing keyword.
- **Changes:** important implementation details.
- **Testing:** state which checks you completed, whether you tested locally, and confirm that no secrets or local environment files are included.
- **Screenshots / recordings:** include these for visible UI changes.
- **Notes for reviewers:** disclose configuration, migration, environment-variable changes, and anything not tested or incomplete.

Be accurate about test results. The template asks for `npm run lint` and `npm run build`; report failures and limitations rather than claiming they passed.

### Link the issue with supported syntax

The PR assignment and labeler workflows extract the **first** matching issue reference from the PR body with this case-insensitive regular expression:

```regex
(close[sd]?|fix(e[sd])?|resolve[sd])?:? #[0-9]+
```

Examples accepted by the pattern include:

- `Closes #123`
- `Closed #123`
- `Close: #123`
- `Fixes #123`
- `Fixes: #123`
- `Fixed #123`
- `Resolves #123`
- `Resolved: #123`

Use the conventional form `Closes #123` in the Related issue section. The keyword must be followed by a space and `#` plus the issue number; the colon is optional. The workflow reads the PR description, not a branch name or a comment. If multiple references match, the first match is used for the assignment and label-copy checks.

## 3. What happens when a PR is opened

Several workflows run independently. Their order is not guaranteed, so a label check may briefly wait for the labeler.

### PR Assignment Check — `pr-assignment-check.yml`

**Trigger:** `pull_request_target` when a PR is opened.

For contributors other than the repository owner, the workflow:

1. Extracts the first supported linked-issue reference from the PR description.
2. Checks whether the PR author is assigned to that issue.
3. If the author is assigned, posts an assignment-verification comment and allows the PR to proceed.
4. If no linked issue is found, the issue cannot be fetched, or the author is not assigned, it adds the `unassigned-pr` label, posts a policy message, and closes the PR.

The first, second, and third-or-later unassigned-PR violations receive progressively stronger messages. The count is based on the author's previously closed PRs carrying the `unassigned-pr` label, plus the current violation. The repository owner is exempt from this check.

**How to avoid a failure:** claim the issue and wait until GitHub shows you as an assignee; then include the correct issue link in the PR description before opening the PR. If the PR was closed by this check, follow the repository's instructions and contact a maintainer rather than repeatedly opening unassigned PRs.

### PR Labeler — `pr-labeler.yml`

**Trigger:** PR opened, edited, synchronized (new commits pushed), or reopened.

The labeler:

- Adds the mandatory `wocs` label to the PR.
- Extracts the first linked issue using the regex above.
- Copies the linked issue's labels to the PR.
- Preserves a level label already present on the PR: if the PR already has `level 1`, `level 2`, or `level 3`, it skips all level labels from the issue so a mentor's manual choice is not overwritten or stacked.
- If no linked issue is found, it applies `wocs` only.

GitHub API calls are retried up to three times for HTTP 408, 429, and 5xx responses, with a short increasing delay. Other errors fail without those retries.

**What contributors should do:** link the correct issue in the PR body and do not try to choose or manipulate the level. If labels are missing, check that the issue link matches the supported syntax and ask a maintainer to review the issue/PR labels.

### PR Label Check — `pr-label-check.yml`

**Trigger:** PR opened, reopened, edited, synchronized, labeled, or unlabeled.

The check requires both:

- At least one `wocs` label.
- **Exactly one** of `level 1`, `level 2`, or `level 3`.

It retries the label inspection three times, waiting 10 seconds between attempts, because the labeler may still be running. Any later label addition or removal triggers the check again. It fails if `wocs` is missing, if no level label exists, or if more than one level label exists.

**Important:** the level is set by a mentor or admin. Do not add, remove, or change level labels yourself. If the check fails, inspect the PR's labels; ask a maintainer to apply the appropriate level or remove an extra one. Once corrected, the label event automatically reruns the check.

### PR Welcome and Assignment — `pr-welcome.yml`

**Trigger:** PR opened or reopened.

The workflow assigns the PR to its author and requests a review from `srnsksyp`, except when `srnsksyp` is the author. It posts the welcome comment only on the initial `opened` event, not on every reopen.

This PR assignment does not replace the separate issue-assignment requirement. A PR can be assigned to its author and still be closed by the assignment check if the author was not assigned to the linked issue before opening it.

## 4. Continuous integration — `ci.yml`

**Triggers:** pull requests targeting `main` and pushes to `main`. The workflow uses Node.js 20, checks out the code, and installs dependencies with:

```bash
npm install --legacy-peer-deps --no-audit --no-fund
```

It uses this install command because the project currently documents `--legacy-peer-deps` for React 19 and the lockfile is not in sync with `package.json`; the workflow therefore does not use `npm ci`.

### Lint (blocking)

The Lint job runs:

```bash
npm run lint
```

A lint failure fails the job and blocks the CI check. Open the Lint job in the Actions run, inspect the reported file and rule, fix the issue, and push a new commit.

### Build / type check (currently non-blocking)

The Build (type check) job runs:

```bash
npm run build
```

It supplies placeholder environment values so the build can run without repository secrets, including placeholder database, auth, GitHub, Google, Stream, OpenAI, Inngest, and public app URL settings. These values are for CI only; they are not real credentials and do not prove that external integrations work.

The build step has `continue-on-error: true`. The workflow comments explain that `next build` also type-checks and currently has existing type errors on `main`; until the main branch builds cleanly, a build failure is reported as a warning and does **not** fail the overall workflow. A failed build adds a warning annotation and a note to the Actions step summary. Contributors should still run the build locally and report failures honestly. Do not treat a green overall CI result as proof that the build succeeded.

The build job is deliberately temporary in this state. The workflow says to remove `continue-on-error` once `main` builds cleanly.

## 5. Troubleshooting checklist

| Symptom | What to check |
| --- | --- |
| `/claim` gets no response | Confirm the comment contains only `/claim`, the issue is open and unassigned, the account is not a bot, and you have fewer than 5 open assigned issues. If the bot says it could not verify your star, ensure you starred the repository and retry; if you already starred it, ask a maintainer for help because GitHub may restrict the workflow's access to stargazer data. |
| PR is closed as unassigned | Confirm you were assigned to the linked issue before opening the PR and that the PR body contains a supported issue reference. |
| Issue labels are not copied | Check the first issue reference in the PR description and confirm that issue has the expected labels. |
| `wocs` is missing | Wait for the labeler; if it remains missing, ask a maintainer to inspect the PR Labeler run and add the required label. |
| Level check fails | A mentor/admin must set exactly one of `level 1`, `level 2`, or `level 3`. |
| Lint fails | Open the Lint job log, fix the reported lint errors, and push a commit. |
| Build warns/fails | Read the Build step output. It is currently non-blocking, but investigate and report the failure; placeholder CI variables do not validate live services. |

For any failed workflow, open the PR's **Checks** tab or the repository's **Actions** tab, select the failed run, and expand the failed job and step. Check whether the run was triggered by the event described above. If the automation appears to have acted incorrectly, share the run link and relevant PR/issue link with a maintainer.

## Workflow reference

| Workflow | Trigger | Main responsibility |
| --- | --- | --- |
| `ci.yml` | PR to `main`; push to `main` | Blocking lint and non-blocking build/type-check warning |
| `issue-claim.yml` | Issue opened; issue comment created | Post claim instructions and process exact `/claim` commands |
| `pr-assignment-check.yml` | PR opened | Verify linked-issue assignment; label and close unassigned PRs |
| `pr-label-check.yml` | PR opened/reopened/edited/synchronized/labeled/unlabeled | Require `wocs` and exactly one level label |
| `pr-labeler.yml` | PR opened/edited/synchronized/reopened | Add `wocs` and copy linked-issue labels while preserving an existing PR level |
| `pr-welcome.yml` | PR opened/reopened | Assign PR author, request maintainer review, and welcome on first open |

