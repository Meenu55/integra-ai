import { toast } from "sonner";

import { generateIcs } from "./generate-ics";

interface DownloadMeeting {
  id: string;
  name: string;
  agenda?: string | null;
  scheduledAt: Date | string | null | undefined;
}

const getFileName = (name: string): string => {
  const safeName = name
    .normalize("NFKC")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);

  return `${safeName || "meeting"}.ics`;
};

export const downloadMeetingIcs = (
  meeting: DownloadMeeting,
  origin: string
): boolean => {
  const content = generateIcs(meeting, { origin, now: new Date() });
  if (!content) {
    toast.error(
      "Could not create a calendar event. Check the scheduled time and meeting details."
    );
    return false;
  }

  let objectUrl: string | undefined;
  let link: HTMLAnchorElement | undefined;
  try {
    const file = new Blob([content], { type: "text/calendar;charset=utf-8" });
    objectUrl = URL.createObjectURL(file);
    link = document.createElement("a");
    link.href = objectUrl;
    link.download = getFileName(meeting.name);
    document.body.appendChild(link);
    link.click();
  } catch (error) {
    link?.remove();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    console.error("Failed to download meeting calendar event", error);
    toast.error("Could not download the calendar event. Please try again.");
    return false;
  }

  link?.remove();
  if (!objectUrl) {
    toast.error("Could not download the calendar event. Please try again.");
    return false;
  }
  const downloadUrl = objectUrl;
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1_000);
  toast.success("Calendar event downloaded.");
  return true;
};
