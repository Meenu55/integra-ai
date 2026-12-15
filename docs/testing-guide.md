# Testing Guide

This guide explains how unit tests are written, organized, and run in
Integra.AI. It is based on the test files that exist in the repository today
and on the checks in `.github/workflows/ci.yml`.

## 1. Test stack

Integra.AI does not use Jest, Vitest, or Playwright. Tests use tools that are
already part of Node.js or already installed:

| Tool | Where it comes from | What it does |
|---|---|---|
| `node:test` | Built into Node.js | `describe`, `it`, `beforeEach`, and the test runner |
| `node:assert` | Built into Node.js | `assert.strictEqual`, `assert.deepStrictEqual`, and other assertions |
| `tsx` | `devDependencies` in `package.json` | Runs TypeScript (`.ts`/`.tsx`) test files directly, with no build step |

`package.json` has no `test` script yet, so tests are run with `npx tsx --test`
(see [section 3](#3-run-the-tests)).

> `tsx` removes TypeScript types but does **not** type-check. A test can pass
> while the file still has a type error. Type errors are caught by
> `npm run build` (see [section 6](#6-checks-that-match-ci)).

## 2. Where tests live and how they are named

Put a test in a `__tests__` folder next to the code it tests, and end the file
name with `.test.ts`:

```text
src/modules/<module>/<area>/__tests__/<name>.test.ts
```

Current test files:

| Test file | Code under test |
|---|---|
| `src/modules/meetings/hooks/__tests__/filters-pagination.test.ts` | `src/lib/filters.ts`, `getClampedPage` in `src/components/data-pagination.tsx` |
| `src/modules/meetings/utils/__tests__/copy-meeting-link.test.ts` | `src/modules/meetings/utils/copy-meeting-link.ts` |

Name the test file after the helper or behavior it covers (for example,
`copy-meeting-link.ts` → `__tests__/copy-meeting-link.test.ts`).

## 3. Run the tests

Install dependencies first, as in [CONTRIBUTING.md](../CONTRIBUTING.md#2-install-dependencies):

```bash
npm install --legacy-peer-deps
```

Run all current unit tests by listing the files:

```bash
npx tsx --test \
  src/modules/meetings/hooks/__tests__/filters-pagination.test.ts \
  src/modules/meetings/utils/__tests__/copy-meeting-link.test.ts
```

Or let the Node.js test runner find every `__tests__/*.test.ts` file. Keep the
quotes, so that Node.js expands the pattern and not your shell. Glob patterns
in `--test` need Node.js 21 or later (this was checked on Node.js 22):

```bash
npx tsx --test "src/**/__tests__/*.test.ts"
```

Run one file:

```bash
npx tsx --test src/modules/meetings/utils/__tests__/copy-meeting-link.test.ts
```

Run only the tests whose name matches a pattern:

```bash
npx tsx --test --test-name-pattern="clipboard" src/modules/meetings/utils/__tests__/copy-meeting-link.test.ts
```

Expected result for the full run on the current `main` branch:

```text
# tests 23
# suites 4
# pass 23
# fail 0
```

When you add a test file, add its path to the first command, or use the glob
command.

## 4. Writing tests for pure helpers

A pure helper takes input and returns output, with no browser, network, or
database access. These are the easiest tests to write, and they need no mocks.
`filters-pagination.test.ts` is the example to follow:

```ts
import { describe, it } from "node:test";
import assert from "node:assert";
import { getClampedPage } from "../../../../components/data-pagination";

describe("getClampedPage", () => {
  it("keeps the page inside the available range", () => {
    assert.strictEqual(getClampedPage(5, 3), 3);
    assert.strictEqual(getClampedPage(0, 3), 1);
  });
});
```

Guidelines taken from the existing tests:

- Import from `node:test` and `node:assert`. Do not add a test framework.
- Use relative imports (`../`), as the current tests do.
- Use one `describe` block for each helper or feature, and one `it` for each
  behavior. Write the `it` name as the expected behavior, for example
  `"resets every filter and pagination to the default page"`.
- Use `assert.strictEqual` for simple values and `assert.deepStrictEqual` for
  objects and arrays.
- Test edge cases as well as the normal case. `filters-pagination.test.ts`
  also checks that the helper does not mutate its input.

If logic is inside a React component or hook, move the decision logic into a
plain exported function (as `getClampedPage` and the helpers in
`src/lib/filters.ts` do), and test that function.

## 5. Mocking browser globals and external services

Tests run in Node.js, not in a browser. `window`, `navigator.clipboard`, and
other browser APIs do not exist there. The project handles this with
**dependency injection**, not with a mocking library.

### Browser globals (`window.location`, `navigator.clipboard`)

`copy-meeting-link.ts` takes the values it needs as optional parameters. It
falls back to the browser globals only when no value is passed:

```ts
export const getMeetingCallUrl = (meetingId: string, origin?: string): string => {
  const rawOrigin =
    origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  // ...
};

export const copyMeetingCallLink = async (
  meetingId: string,
  options?: {
    origin?: string;
    clipboard?: Pick<Clipboard, "writeText">;
  }
): Promise<boolean> => {
  // ...
};
```

The test passes a fake origin and a fake clipboard object. No global is
changed:

```ts
const mockClipboard = {
  writeText: async (text: string) => {
    writtenText = text;
  },
};

const success = await copyMeetingCallLink("meeting 456", {
  origin: "https://example.com/",
  clipboard: mockClipboard,
});
```

The same test file also covers the failure paths: a `writeText` that throws
(permission denied), and `clipboard: undefined` (clipboard not available).

### Module functions with side effects (`toast` from `sonner`)

To check which message the user sees, the test replaces `toast.success` and
`toast.error` in `beforeEach` with functions that record the message:

```ts
beforeEach(() => {
  successMessages = [];
  errorMessages = [];
  toast.success = ((msg: string) => {
    successMessages.push(msg);
    return "" as unknown as number | string;
  }) as unknown as typeof toast.success;
  // toast.error is replaced the same way
});
```

The replacement stays in place for the rest of the test file. If another
test in the same file needs the real function, save the original and put it
back in an `afterEach`.

### External SDKs (Stream, OpenAI, Inngest)

No current test calls Stream, OpenAI, or Inngest. Unit tests must never call
these services or need real API keys. Use the same approach as the clipboard
example:

1. Put the logic you want to test in a function that receives the client (or
   the one method it needs) as a parameter, instead of importing the shared
   client inside that function.
2. In the test, pass a small fake object that has only the methods the
   function calls, and record the arguments it receives.

Do not import these modules from a test file:

- `src/lib/stream-video.ts` and `src/lib/stream-chat.ts` start with
  `import "server-only"`. Importing them outside Next.js fails with
  `This module cannot be imported from a Client Component module`.
- `src/app/api/webhook/route.ts` creates an OpenAI client when the module is
  loaded, from `process.env.OPENAI_API_KEY`.
- `src/inngest/client.ts` creates the Inngest client when the module is
  loaded.

If a helper you want to test is in one of these files, move it to a separate
file that does not import the SDK client.

## 6. Checks that match CI

`.github/workflows/ci.yml` runs two jobs on every pull request to `main`, on
Node.js 20:

| CI job | Command | Blocks the PR? |
|---|---|---|
| Lint | `npm run lint` | Yes |
| Build (type check) | `npm run build` | No. The step has `continue-on-error: true` and only shows a warning |

Both jobs install dependencies with:

```bash
npm install --legacy-peer-deps --no-audit --no-fund
```

Run the same checks locally:

```bash
npm run lint
npm run build
```

`npm run build` also type-checks the project. CI runs it with placeholder
environment variables (see the `env` block of the `build` job in `ci.yml`), so
the build does not need real secrets.

CI does **not** run the unit tests yet. Run them yourself with the commands in
[section 3](#3-run-the-tests) before you open or update a pull request, and
list the result in the **Testing** section of the pull request.

## 7. Checklist before opening a pull request

- [ ] New or changed logic has tests in a `__tests__/*.test.ts` file.
- [ ] `npx tsx --test ...` passes for all test files.
- [ ] `npm run lint` passes.
- [ ] `npm run build` result is checked.
- [ ] No test calls a real external service or needs real API keys.
