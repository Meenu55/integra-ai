import { format, formatDistanceStrict } from "date-fns";

export const hasValidIsoCalendarDate = (value: string): boolean => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;

  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth =
    [
      31,
      isLeapYear ? 29 : 28,
      31,
      30,
      31,
      30,
      31,
      31,
      30,
      31,
      30,
      31,
    ][month - 1] ?? 0;

  return day >= 1 && day <= daysInMonth;
};

export const hasExplicitIsoTimezone = (value: string): boolean =>
  /(?:Z|[+-]\d{2}:\d{2})$/i.test(value);

export const parseScheduledAt = (
  value: Date | string | null | undefined
): Date | null => {
  if (value == null) return null;
  if (
    typeof value === "string" &&
    (!hasValidIsoCalendarDate(value) || !hasExplicitIsoTimezone(value))
  ) {
    return null;
  }

  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
};

export const combineLocalDateAndTime = (
  date: Date,
  time: string
): Date | null => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!Number.isFinite(date.getTime()) || !match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const result = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    hours,
    minutes
  );

  if (
    result.getFullYear() !== date.getFullYear() ||
    result.getMonth() !== date.getMonth() ||
    result.getDate() !== date.getDate() ||
    result.getHours() !== hours ||
    result.getMinutes() !== minutes
  ) {
    return null;
  }

  return result;
};

export const formatMeetingScheduleDate = (date: Date): string =>
  format(date, "MMM d, yyyy 'at' h:mm a");

export const formatMeetingCountdown = (
  scheduledAt: Date | string | null | undefined,
  now: Date | number
): string | null => {
  const date = parseScheduledAt(scheduledAt);
  const currentTime = typeof now === "number" ? new Date(now) : now;

  if (!date || !Number.isFinite(currentTime.getTime())) return null;

  const distance = formatDistanceStrict(date, currentTime);
  if (date.getTime() > currentTime.getTime()) {
    return `Starts in ${distance}`;
  }
  if (date.getTime() === currentTime.getTime()) return "Starts now";
  return `Scheduled ${distance} ago`;
};
