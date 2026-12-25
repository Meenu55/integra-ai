import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { escapeIcsText, foldIcsLine, generateIcs } from "../generate-ics";

const options = {
  origin: "https://example.com",
  now: new Date("2026-11-01T00:00:00.000Z"),
};

describe("generateIcs", () => {
  it("writes UTC timestamps, a stable UID, duration, summary, agenda, and join URL", () => {
    const content = generateIcs(
      {
        id: "meeting-123",
        name: "Quarterly review",
        agenda: "Review goals",
        scheduledAt: "2026-10-31T23:45:00-04:00",
      },
      options
    );

    assert.ok(content);
    assert.match(content, /UID:meeting-123@example\.com\r\n/);
    assert.match(content, /DTSTAMP:20261101T000000Z\r\n/);
    assert.match(content, /DTSTART:20261101T034500Z\r\n/);
    assert.match(content, /DURATION:PT30M\r\n/);
    assert.match(content, /SUMMARY:Quarterly review\r\n/);
    assert.match(content, /DESCRIPTION:Review goals\r\n/);
    assert.match(content, /URL:https:\/\/example\.com\/call\/meeting-123\r\n/);
    assert.match(content, /END:VCALENDAR\r\n$/);
    assert.equal(content.replace(/\r\n/g, "").includes("\r"), false);
    assert.equal(content.replace(/\r\n/g, "").includes("\n"), false);
  });

  it("escapes RFC 5545 text punctuation, backslashes, and line breaks", () => {
    assert.equal(
      escapeIcsText("Comma, semicolon; slash\\\r\nnext\nlast"),
      "Comma\\, semicolon\\; slash\\\\\\nnext\\nlast"
    );

    const content = generateIcs(
      {
        id: "meeting-123",
        name: "Review, planning; follow-up\\",
        agenda: "First line\r\nSecond, line; slash\\ end",
        scheduledAt: "2026-11-01T03:45:00.000Z",
      },
      options
    );
    assert.ok(content);
    assert.match(content, /SUMMARY:Review\\, planning\\; follow-up\\\\\r\n/);
    assert.match(
      content,
      /DESCRIPTION:First line\\nSecond\\, line\\; slash\\\\ end\r\n/
    );
  });

  it("folds lines at no more than 75 UTF-8 octets without splitting characters", () => {
    const line = `SUMMARY:${"é".repeat(80)}`;
    const folded = foldIcsLine(line);
    const physicalLines = folded.split("\r\n");

    assert.ok(physicalLines.length > 1);
    assert.ok(physicalLines.slice(1).every((part) => part.startsWith(" ")));
    assert.ok(
      physicalLines.every((part) => Buffer.byteLength(part, "utf8") <= 75)
    );
    assert.equal(
      physicalLines
        .map((part, index) => (index === 0 ? part : part.slice(1)))
        .join(""),
      line
    );
  });

  it("returns null for missing, invalid, or out-of-range scheduled times", () => {
    const meeting = {
      id: "meeting-123",
      name: "Quarterly review",
    };

    assert.equal(
      generateIcs({ ...meeting, scheduledAt: null }, options),
      null
    );
    assert.equal(
      generateIcs({ ...meeting, scheduledAt: "not-a-date" }, options),
      null
    );
    assert.equal(
      generateIcs(
        { ...meeting, scheduledAt: "2026-02-31T03:45:00.000Z" },
        options
      ),
      null
    );
    assert.equal(
      generateIcs(
        { ...meeting, scheduledAt: "2026-11-01T03:45:00" },
        options
      ),
      null
    );
    assert.equal(
      generateIcs(
        { ...meeting, scheduledAt: "0000-01-01T03:45:00.000Z" },
        options
      ),
      null
    );
    assert.equal(
      generateIcs(
        { ...meeting, scheduledAt: "9999-12-31T23:45:00.000Z" },
        options
      ),
      null
    );
  });

  it("returns null for invalid origins and missing meeting identifiers", () => {
    assert.equal(
      generateIcs(
        {
          id: "meeting-123",
          name: "Quarterly review",
          scheduledAt: "2026-11-01T03:45:00.000Z",
        },
        { ...options, origin: "not-an-origin" }
      ),
      null
    );
    assert.equal(
      generateIcs(
        {
          id: "",
          name: "Quarterly review",
          scheduledAt: "2026-11-01T03:45:00.000Z",
        },
        options
      ),
      null
    );
    assert.equal(
      generateIcs(
        {
          id: "\uD800",
          name: "Quarterly review",
          scheduledAt: "2026-11-01T03:45:00.000Z",
        },
        options
      ),
      null
    );
  });
});
