export interface LiveCaption {
  speakerId: string;
  speakerName: string;
  startTime: string;
  endTime: string;
  text: string;
}

export const isNewLiveCaption = (
  seenKeys: Set<string>,
  caption: {
    speakerId?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    text?: string | null;
  }
): boolean => {
  const { speakerId, startTime, endTime, text } = caption;
  if (!speakerId?.trim() || !startTime?.trim()) {
    return true;
  }

  const key = JSON.stringify([speakerId, startTime, endTime, text]);
  if (seenKeys.has(key)) return false;

  seenKeys.add(key);
  return true;
};

export const formatLiveCaptionTimestamp = (startTime: string): string => {
  if (!startTime.trim()) return "Time unavailable";

  const date = new Date(startTime);
  if (!Number.isFinite(date.getTime())) return startTime;

  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

export const formatLiveCaptionsForCopy = (
  captions: LiveCaption[]
): string =>
  captions
    .map(
      ({ speakerName, startTime, text }) =>
        `[${formatLiveCaptionTimestamp(startTime)}] ${speakerName}: ${text}`
    )
    .join("\n");
