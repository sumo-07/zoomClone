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
