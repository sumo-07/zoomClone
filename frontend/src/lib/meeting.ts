import type { Meeting } from "@/types/meeting";

/**
 * Format a 10-digit meeting code like "8421930441" -> "842 193 0441" for UI display.
 */
export function formatMeetingCode(code: string): string {
  const digits = code.replace(/\D/g, "");
  if (digits.length === 10) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  if (digits.length === 9) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return digits.replace(/(\d{3})(?=\d)/g, "$1 ").trim() || code;
}

/**
 * Extract a clean meeting code from raw digits, spaced/dashed code, or a full invite URL.
 */
export function parseMeetingCodeFromInput(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Handle full invite URLs like https://host/meeting/8421930441
  const urlMatch = trimmed.match(/\/meeting\/([^/?#]+)/i);
  const candidate = urlMatch ? decodeURIComponent(urlMatch[1]) : trimmed;

  const digits = candidate.replace(/\D/g, "");
  if (digits.length >= 6 && digits.length <= 12) {
    return digits;
  }

  // Fallback for alphanumeric room codes if any
  const cleanAlpha = candidate.replace(/[^a-zA-Z0-9_-]/g, "");
  return cleanAlpha.length >= 4 ? cleanAlpha : null;
}

export function buildInviteLink(code: string, passcode?: string | null): string {
  const cleanCode = code.replace(/\s+/g, "");
  const suffix = passcode ? `?pwd=${encodeURIComponent(passcode)}` : "";
  if (typeof window === "undefined") {
    return `/meeting/${cleanCode}${suffix}`;
  }
  return `${window.location.origin}/meeting/${cleanCode}${suffix}`;
}

export function getStoredMeetingPasscode(code: string): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(`zoom_meeting_passcode_${code}`);
}

export function storeMeetingPasscode(code: string, passcode?: string | null): void {
  if (typeof window === "undefined" || !passcode) return;
  window.sessionStorage.setItem(`zoom_meeting_passcode_${code}`, passcode);
}

export async function copyInviteLink(code: string, passcode?: string | null): Promise<boolean> {
  const link = buildInviteLink(code, passcode ?? getStoredMeetingPasscode(code));
  try {
    await navigator.clipboard.writeText(link);
    return true;
  } catch {
    // Fallback for non-HTTPS or restricted clipboard contexts
    try {
      const textarea = document.createElement("textarea");
      textarea.value = link;
      textarea.setAttribute("readonly", "");
      textarea.className = "srOnly";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
}

export function formatClockTime(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatClockDate(date: Date): string {
  return date.toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export function formatTodayShort(date: Date): string {
  const monthDay = date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
  return `Today, ${monthDay}`;
}

export function formatMeetingTimeRange(
  isoString?: string | null,
  durationMinutes = 30
): string {
  if (!isoString) return "Instant Meeting";
  const start = new Date(isoString);
  if (Number.isNaN(start.getTime())) return "Scheduled";

  const end = new Date(start.getTime() + (durationMinutes || 30) * 60_000);
  const startStr = start.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  const endStr = end.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

  const now = new Date();
  const isToday =
    start.getFullYear() === now.getFullYear() &&
    start.getMonth() === now.getMonth() &&
    start.getDate() === now.getDate();

  if (isToday) {
    return `${startStr} - ${endStr}`;
  }

  const dayStr = start.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
  return `${dayStr}, ${startStr} - ${endStr}`;
}

export function formatMeetingTime(isoString?: string | null): string {
  if (!isoString) return "Instant Meeting";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Scheduled";

  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const timeStr = date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

  if (isToday) {
    return `Today, ${timeStr}`;
  }

  const dayStr = date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
  return `${dayStr}, ${timeStr}`;
}

export function formatDuration(minutes?: number): string {
  if (!minutes || minutes <= 0) return "30 min";
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs} hr` : `${hrs} hr ${mins} min`;
}

export function getInitials(name?: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function getMeetingDate(meeting: Meeting): Date | null {
  const raw = meeting.scheduled_at ?? meeting.created_at;
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isMeetingExpired(meeting: Meeting, nowMs = Date.now()): boolean {
  if (meeting.status === "active") return false;
  if (meeting.is_instant) return meeting.status === "ended";
  if (meeting.status === "ended" && meeting.can_restart === false) return true;
  if (!meeting.scheduled_at) return false;
  const recurrenceType = (meeting.recurrence_type || meeting.recurrence || "never").toLowerCase();
  if (recurrenceType !== "never" && !meeting.id.includes(":occurrence:")) {
    if (meeting.recurrence_end_date) {
      const endLimit = new Date(meeting.recurrence_end_date);
      if (!Number.isNaN(endLimit.getTime()) && endLimit.getTime() < nowMs) {
        return true;
      }
    }
    return false;
  }
  const startMs = new Date(meeting.scheduled_at).getTime();
  if (Number.isNaN(startMs)) return false;
  const endMs = startMs + (meeting.duration_minutes || 30) * 60_000;
  return endMs < nowMs;
}

export function formatDateHeaderLabel(date: Date): string {
  const now = new Date();
  if (isSameDay(date, now)) {
    return formatTodayShort(date);
  }
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

const WEEKDAY_TOKEN_MAP: Record<string, number> = {
  su: 0,
  sun: 0,
  sunday: 0,
  mo: 1,
  mon: 1,
  monday: 1,
  tu: 2,
  tue: 2,
  tuesday: 2,
  we: 3,
  wed: 3,
  wednesday: 3,
  th: 4,
  thu: 4,
  thursday: 4,
  fr: 5,
  fri: 5,
  friday: 5,
  sa: 6,
  sat: 6,
  saturday: 6,
};

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

function endOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

function makeOccurrenceDate(base: Date, year: number, month: number, day: number): Date {
  return new Date(
    year,
    month,
    day,
    base.getHours(),
    base.getMinutes(),
    base.getSeconds(),
    base.getMilliseconds()
  );
}

function parseRecurrenceDays(days?: Array<number | string> | null): number[] {
  if (!Array.isArray(days) || days.length === 0) return [];
  const parsed = new Set<number>();
  for (const item of days) {
    if (typeof item === "number" && item >= 0 && item <= 6) {
      parsed.add(item);
    } else if (typeof item === "string") {
      const normalized = item.trim().toLowerCase();
      if (normalized in WEEKDAY_TOKEN_MAP) {
        parsed.add(WEEKDAY_TOKEN_MAP[normalized]);
      } else {
        const num = Number(normalized);
        if (!Number.isNaN(num) && num >= 0 && num <= 6) parsed.add(num);
      }
    }
  }
  return Array.from(parsed).sort((a, b) => a - b);
}

function getSeriesKey(meeting: Meeting): string {
  if (meeting.series_id) return meeting.series_id;
  const baseId = meeting.id.replace(/:(occurrence:\d+|active)$/, "");
  return baseId || meeting.code;
}

export function getDefaultRecurrenceCount(
  recurrence: "never" | "daily" | "weekly" | "monthly",
  startDate: Date
): number {
  if (recurrence === "never") return 1;
  const validDate = Number.isNaN(startDate.getTime()) ? new Date() : startDate;
  const lastDayOfMonth = new Date(
    validDate.getFullYear(),
    validDate.getMonth() + 1,
    0
  ).getDate();

  if (recurrence === "daily") {
    return Math.min(52, Math.max(2, lastDayOfMonth - validDate.getDate() + 1));
  }

  if (recurrence === "weekly") {
    return Math.min(
      52,
      Math.max(2, Math.floor((lastDayOfMonth - validDate.getDate()) / 7) + 1)
    );
  }

  // Monthly: remaining months through December, or 12 when starting in December
  const remainingMonths = 12 - validDate.getMonth();
  return remainingMonths < 2 ? 12 : remainingMonths;
}

/**
 * Expand scheduled/live recurring meetings across [rangeStart, rangeEnd] (inclusive),
 * preserving the original scheduled_at hour/minute and deduplicating by (seriesKey, dateKey).
 */
export function expandMeetingsForDateRange(
  meetings: Meeting[],
  rangeStart: Date,
  rangeEnd: Date
): Meeting[] {
  const windowStart = startOfDay(rangeStart);
  const windowEnd = endOfDay(rangeEnd);
  if (windowEnd < windowStart) return [];

  const result: Meeting[] = [];
  const seen = new Set<string>();

  const pushIfInRange = (
    meeting: Meeting,
    occDate: Date,
    baseDayStart: Date,
    isSynthetic: boolean
  ) => {
    const dateKey = toDateKey(occDate);
    const dedupKey = `${getSeriesKey(meeting)}|${dateKey}`;
    if (seen.has(dedupKey)) return;
    if (occDate < baseDayStart || occDate < windowStart || occDate > windowEnd) return;
    seen.add(dedupKey);
    if (!isSynthetic) {
      result.push(meeting);
      return;
    }
    const baseId = meeting.id.replace(/:(occurrence:\d+|active)$/, "");
    result.push({
      ...meeting,
      id: `${baseId}:occurrence:${dateKey}`,
      scheduled_at: occDate.toISOString(),
    });
  };

  for (const meeting of meetings) {
    const baseDate = getMeetingDate(meeting);
    if (!baseDate) continue;
    const baseDayStart = startOfDay(baseDate);

    const recurrenceType = (meeting.recurrence_type || meeting.recurrence || "never").toLowerCase();
    const isActiveInstance = /:active$/.test(meeting.id);

    if (
      meeting.status === "ended" ||
      isActiveInstance ||
      !meeting.scheduled_at ||
      (recurrenceType !== "daily" && recurrenceType !== "weekly" && recurrenceType !== "monthly")
    ) {
      pushIfInRange(meeting, baseDate, baseDayStart, false);
      continue;
    }

    const occMatch = meeting.id.match(/:occurrence:(\d+)$/);
    const startIndex = occMatch ? Number(occMatch[1]) : 0;
    const rawCount = meeting.recurrence_count;
    const maxOccurrences =
      rawCount && rawCount > 0 ? Math.max(1, rawCount - startIndex) : 365;

    let effectiveEnd = windowEnd;
    if (meeting.recurrence_end_date) {
      const parsedEnd = new Date(meeting.recurrence_end_date);
      if (!Number.isNaN(parsedEnd.getTime())) {
        const recEnd = endOfDay(parsedEnd);
        if (recEnd < effectiveEnd) effectiveEnd = recEnd;
      }
    }

    const interval = Math.max(1, meeting.recurrence_interval ?? 1);
    const weeklyDays = recurrenceType === "weekly" ? parseRecurrenceDays(meeting.recurrence_days) : [];

    if (recurrenceType === "weekly" && weeklyDays.length > 0) {
      const baseWeekSunday = startOfDay(addDays(baseDate, -baseDate.getDay()));
      let generated = 0;
      for (let weekStep = 0; generated < maxOccurrences; weekStep += interval) {
        const weekStart = addDays(baseWeekSunday, weekStep * 7);
        if (weekStart > effectiveEnd) break;
        for (const weekday of weeklyDays) {
          const dayDate = addDays(weekStart, weekday);
          const occDate = makeOccurrenceDate(
            baseDate,
            dayDate.getFullYear(),
            dayDate.getMonth(),
            dayDate.getDate()
          );
          if (occDate < baseDate) continue;
          if (occDate > effectiveEnd) {
            generated = maxOccurrences;
            break;
          }
          pushIfInRange(meeting, occDate, baseDayStart, generated > 0);
          generated += 1;
          if (generated >= maxOccurrences) break;
        }
      }
      continue;
    }

    for (let step = 0; step < maxOccurrences; step += 1) {
      let occDate: Date;
      if (recurrenceType === "daily") {
        occDate = makeOccurrenceDate(
          baseDate,
          baseDate.getFullYear(),
          baseDate.getMonth(),
          baseDate.getDate() + step * interval
        );
      } else if (recurrenceType === "weekly") {
        occDate = makeOccurrenceDate(
          baseDate,
          baseDate.getFullYear(),
          baseDate.getMonth(),
          baseDate.getDate() + step * 7 * interval
        );
      } else {
        // Monthly: clamp day to the target month's last day while preserving hour/minute
        const totalMonths = baseDate.getMonth() + step * interval;
        const targetYear = baseDate.getFullYear() + Math.floor(totalMonths / 12);
        const targetMonth = ((totalMonths % 12) + 12) % 12;
        const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
        const targetDay = Math.min(baseDate.getDate(), daysInMonth);
        occDate = makeOccurrenceDate(baseDate, targetYear, targetMonth, targetDay);
      }

      if (occDate > effectiveEnd) break;
      pushIfInRange(meeting, occDate, baseDayStart, step > 0);
    }
  }

  return result;
}
