import type {
  ControlPayload,
  CreateMeetingRequest,
  JoinMeetingRequest,
  JoinMeetingResponse,
  Meeting,
} from "@/types/meeting";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || "http://localhost:8000";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") {
        message = data.detail;
      } else if (typeof data?.message === "string") {
        message = data.message;
      }
    } catch {
      // Fallback to HTTP status message if body is not JSON
    }
    throw new ApiError(message, res.status);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export async function listMeetings(): Promise<Meeting[]> {
  const data = await request<Meeting[] | { meetings: Meeting[] }>("/api/meetings");
  return Array.isArray(data) ? data : data.meetings ?? [];
}

export function createMeeting(payload: CreateMeetingRequest): Promise<Meeting> {
  return request<Meeting>("/api/meetings", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getMeeting(code: string): Promise<Meeting> {
  return request<Meeting>(`/api/meetings/${encodeURIComponent(code)}`);
}

export function joinMeeting(
  code: string,
  payload: JoinMeetingRequest
): Promise<JoinMeetingResponse> {
  return request<JoinMeetingResponse>(`/api/meetings/${encodeURIComponent(code)}/join`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function leaveMeeting(code: string, participantId: string): Promise<void> {
  return request<void>(`/api/meetings/${encodeURIComponent(code)}/leave`, {
    method: "POST",
    headers: {
      "X-Participant-Id": participantId,
    },
    body: JSON.stringify({ participant_id: participantId }),
  });
}

export function updateControls(
  code: string,
  participantId: string,
  payload: ControlPayload
): Promise<void> {
  return request<void>(`/api/meetings/${encodeURIComponent(code)}/controls`, {
    method: "PATCH",
    headers: {
      "X-Participant-Id": participantId,
    },
    body: JSON.stringify(payload),
  });
}

export function endMeeting(code: string, participantId: string): Promise<void> {
  return request<void>(`/api/meetings/${encodeURIComponent(code)}/end`, {
    method: "POST",
    headers: {
      "X-Participant-Id": participantId,
    },
  });
}
