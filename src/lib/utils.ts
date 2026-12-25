import { clsx, type ClassValue } from "clsx"
import humanizeDuration from "humanize-duration";
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDuration(seconds: number) {
  return humanizeDuration(seconds * 1000, {
    largest: 1,
    round: true,
    units: ["h", "m", "s"],
  });
}

/** Formats meeting history duration, returning "No duration" for missing or non-positive values. */
export function formatMeetingDuration(
  duration: number | string | null | undefined
): string {
  if (duration == null) {
    return "No duration";
  }

  const parsedDuration = Number(duration);
  if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
    return "No duration";
  }

  return formatDuration(parsedDuration);
}