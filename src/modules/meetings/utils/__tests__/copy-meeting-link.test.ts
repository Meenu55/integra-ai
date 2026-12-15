import { describe, it, beforeEach } from "node:test";
import assert from "node:assert";
import { toast } from "sonner";
import { getMeetingCallUrl, copyMeetingCallLink } from "../copy-meeting-link";

describe("copyMeetingCallLink utility", () => {
  let successMessages: string[] = [];
  let errorMessages: string[] = [];

  beforeEach(() => {
    successMessages = [];
    errorMessages = [];
    toast.success = ((msg: string) => {
      successMessages.push(msg);
      return "" as unknown as number | string;
    }) as unknown as typeof toast.success;
    toast.error = ((msg: string) => {
      errorMessages.push(msg);
      return "" as unknown as number | string;
    }) as unknown as typeof toast.error;
  });

  it("generates correct meeting call URL with provided origin", () => {
    const url = getMeetingCallUrl("meeting-123", "https://integra.ai");
    assert.strictEqual(url, "https://integra.ai/call/meeting-123");
  });

  it("generates correct meeting call URL with localhost origin", () => {
    const url = getMeetingCallUrl("abc-def", "http://localhost:3000");
    assert.strictEqual(url, "http://localhost:3000/call/abc-def");
  });

  it("strips trailing slashes from origin to avoid duplicate slashes", () => {
    const singleSlash = getMeetingCallUrl("meeting-123", "https://integra.ai/");
    assert.strictEqual(singleSlash, "https://integra.ai/call/meeting-123");

    const multiSlash = getMeetingCallUrl("meeting-123", "https://integra.ai///");
    assert.strictEqual(multiSlash, "https://integra.ai/call/meeting-123");
  });

  it("encodes special characters, spaces, and fragments in meetingId", () => {
    const url = getMeetingCallUrl("call 123/special?test=1#frag", "https://app.com");
    assert.strictEqual(
      url,
      `https://app.com/call/${encodeURIComponent("call 123/special?test=1#frag")}`
    );
    assert.strictEqual(
      url,
      "https://app.com/call/call%20123%2Fspecial%3Ftest%3D1%23frag"
    );
  });

  it("successfully writes to clipboard, displays success toast, and returns true", async () => {
    let writtenText = "";
    const mockClipboard = {
      writeText: async (text: string) => {
        writtenText = text;
      },
    };

    const success = await copyMeetingCallLink("meeting 456", {
      origin: "https://example.com/",
      clipboard: mockClipboard,
    });

    assert.strictEqual(success, true);
    assert.strictEqual(writtenText, "https://example.com/call/meeting%20456");
    assert.strictEqual(successMessages.length, 1);
    assert.strictEqual(successMessages[0], "Meeting link copied to clipboard!");
    assert.strictEqual(errorMessages.length, 0);
  });

  it("handles clipboard rejection / permission denied gracefully, shows error toast, and returns false", async () => {
    const mockClipboard = {
      writeText: async () => {
        throw new Error("Permission denied");
      },
    };

    const success = await copyMeetingCallLink("meeting-789", {
      origin: "https://example.com",
      clipboard: mockClipboard,
    });

    assert.strictEqual(success, false);
    assert.strictEqual(errorMessages.length, 1);
    assert.strictEqual(
      errorMessages[0],
      "Could not copy the meeting link. Check clipboard permissions and try again."
    );
    assert.strictEqual(successMessages.length, 0);
  });

  it("handles unavailable clipboard safely, shows error toast, and returns false", async () => {
    const success = await copyMeetingCallLink("meeting-no-clipboard", {
      origin: "https://example.com",
      clipboard: undefined,
    });

    assert.strictEqual(success, false);
    assert.strictEqual(errorMessages.length, 1);
    assert.strictEqual(
      errorMessages[0],
      "Clipboard access is unavailable in this browser."
    );
    assert.strictEqual(successMessages.length, 0);
  });
});
