import {
  hasExplicitIsoTimezone,
  hasValidIsoCalendarDate,
} from "./meeting-schedule";

interface IcsMeeting {
  id: string;
  name: string;
  agenda?: string | null;
  scheduledAt: Date | string | null | undefined;
}

interface GenerateIcsOptions {
  origin: string;
  now: Date;
}

const formatUtcDateTime = (date: Date): string | null => {
  const year = date.getUTCFullYear();
  if (!Number.isFinite(date.getTime()) || year < 1 || year > 9999) return null;

  const pad = (value: number) => String(value).padStart(2, "0");
  return `${String(year).padStart(4, "0")}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
};

export const escapeIcsText = (value: string): string =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");

export const foldIcsLine = (line: string): string => {
  const encoder = new TextEncoder();
  let folded = "";
  let lineLength = 0;

  for (const character of line) {
    const characterLength = encoder.encode(character).length;
    if (lineLength + characterLength > 75) {
      folded += "\r\n ";
      lineLength = 1;
    }

    folded += character;
    lineLength += characterLength;
  }

  return folded;
};

export const generateIcs = (
  meeting: IcsMeeting,
  options: GenerateIcsOptions
): string | null => {
  if (!meeting.id.trim() || !meeting.name.trim()) return null;

  const scheduledAt =
    meeting.scheduledAt instanceof Date
      ? new Date(meeting.scheduledAt.getTime())
      : meeting.scheduledAt &&
          hasValidIsoCalendarDate(meeting.scheduledAt) &&
          hasExplicitIsoTimezone(meeting.scheduledAt)
        ? new Date(meeting.scheduledAt)
        : null;
  if (!scheduledAt || !Number.isFinite(scheduledAt.getTime())) return null;

  const dtStart = formatUtcDateTime(scheduledAt);
  const endDate = new Date(scheduledAt.getTime() + 30 * 60 * 1000);
  if (!dtStart || !formatUtcDateTime(endDate)) return null;

  const dtStamp = formatUtcDateTime(options.now);
  if (!dtStamp) return null;

  let baseUrl: URL;
  try {
    baseUrl = new URL(options.origin);
  } catch {
    return null;
  }
  if (baseUrl.protocol !== "http:" && baseUrl.protocol !== "https:") return null;

  let encodedId: string;
  try {
    encodedId = encodeURIComponent(meeting.id);
  } catch {
    return null;
  }
  const joinUrl = new URL(`/call/${encodedId}`, baseUrl.origin).toString();
  const uid = `${encodedId}@${baseUrl.hostname}`;

  // Meetings have no planned duration field; exports use the selected 30-minute default.
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Integra AI//Scheduled Meeting//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    "DURATION:PT30M",
    `SUMMARY:${escapeIcsText(meeting.name)}`,
    `DESCRIPTION:${escapeIcsText(meeting.agenda ?? "")}`,
    `URL:${joinUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
};
