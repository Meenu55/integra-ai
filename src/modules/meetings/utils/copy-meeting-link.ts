import { toast } from "sonner";

export const getMeetingCallUrl = (meetingId: string, origin?: string): string => {
  const rawOrigin =
    origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  const normalizedOrigin = rawOrigin.replace(/\/+$/, "");
  const encodedId = encodeURIComponent(meetingId);
  return `${normalizedOrigin}/call/${encodedId}`;
};

export const copyMeetingCallLink = async (
  meetingId: string,
  options?: {
    origin?: string;
    clipboard?: Pick<Clipboard, "writeText">;
  }
): Promise<boolean> => {
  const url = getMeetingCallUrl(meetingId, options?.origin);

  const clipboard =
    options?.clipboard ??
    (typeof navigator !== "undefined" ? navigator.clipboard : undefined);

  if (!clipboard || typeof clipboard.writeText !== "function") {
    toast.error("Clipboard access is unavailable in this browser.");
    return false;
  }

  try {
    await clipboard.writeText(url);
    toast.success("Meeting link copied to clipboard!");
    return true;
  } catch {
    toast.error("Could not copy the meeting link. Check clipboard permissions and try again.");
    return false;
  }
};
