import type {
  ControlPayload,
  CreateMeetingRequest,
  JoinMeetingRequest,
  JoinMeetingResponse,
  Meeting,
  ChatHistoryResponse,
  ChatConversation,
  MeetingStatus,
  Participant,
  WaitingRoomStatus,
} from "@/types/meeting";

export const API_BASE_URL =
  "";

export const WEBSOCKET_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || "http://localhost:8000";

export interface UserProfile {
  name: string;
  email: string;
}

export interface AuthAccount extends UserProfile {
  id: string;
  is_default: boolean;
}

interface RawMeeting {
  id: string;
  code?: string;
  meeting_code?: string;
  title: string;
  description?: string | null;
  timezone_name?: string;
  recurrence?: string;
  recurrence_count?: number;
  series_id?: string | null;
  invitees?: string | null;
  passcode?: string | null;
  restart_expires_at?: string | null;
  can_restart?: boolean;
  waiting_room?: boolean;
  chat_permission?: "no_one" | "host_only" | "everyone_publicly" | "everyone_publicly_and_privately";
  is_locked?: boolean;
  participants_can_unmute?: boolean;
  participants_can_start_video?: boolean;
  participants_can_chat?: boolean;
  participants_can_rename_self?: boolean;
  host_video?: boolean;
  participant_video?: boolean;
  audio_type?: string;
  join_before_host_minutes?: number;
  mute_on_entry?: boolean;
  record_locally?: boolean;
  requires_passcode?: boolean;
  host_name?: string;
  scheduled_at?: string | null;
  duration_minutes?: number | null;
  status: string;
  is_instant?: boolean;
  created_at?: string;
  ended_at?: string | null;
  participant_count?: number;
  host_token?: string | null;
}

export interface RawParticipant {
  id?: string;
  participant_id?: string;
  meeting_code?: string;
  meeting_id?: string;
  name?: string;
  display_name?: string;
  is_host?: boolean;
  role?: string;
  is_muted?: boolean;
  is_camera_off?: boolean;
  is_video_on?: boolean;
  is_screen_sharing?: boolean;
  is_waiting?: boolean;
  allow_multi_pin?: boolean;
  joined_at?: string;
}

function normalizeStatus(status: string): MeetingStatus {
  if (status === "live" || status === "active") return "active";
  if (status === "ended") return "ended";
  return "scheduled";
}

function normalizeMeeting(raw: RawMeeting): Meeting {
  return {
    id: raw.id,
    code: raw.code ?? raw.meeting_code ?? "",
    title: raw.title,
    description: raw.description ?? null,
    timezone_name: raw.timezone_name,
    recurrence: raw.recurrence,
    recurrence_count: raw.recurrence_count,
    series_id: raw.series_id ?? null,
    invitees: raw.invitees ?? null,
    passcode: raw.passcode ?? null,
    restart_expires_at: raw.restart_expires_at ?? null,
    can_restart: raw.can_restart,
    waiting_room: raw.waiting_room,
    chat_permission: raw.chat_permission,
    is_locked: raw.is_locked,
    participants_can_unmute: raw.participants_can_unmute,
    participants_can_start_video: raw.participants_can_start_video,
    participants_can_chat: raw.participants_can_chat,
    participants_can_rename_self: raw.participants_can_rename_self,
    host_video: raw.host_video,
    participant_video: raw.participant_video,
    audio_type: raw.audio_type,
    join_before_host_minutes: raw.join_before_host_minutes,
    mute_on_entry: raw.mute_on_entry,
    record_locally: raw.record_locally,
    requires_passcode: raw.requires_passcode,
    host_name: raw.host_name,
    scheduled_at: raw.scheduled_at ?? null,
    duration_minutes: raw.duration_minutes ?? undefined,
    status: normalizeStatus(raw.status),
    is_instant: Boolean(raw.is_instant),
    created_at: raw.created_at,
    ended_at: raw.ended_at ?? null,
    participant_count: raw.participant_count,
    ...(raw.host_token ? { host_token: raw.host_token } : {}),
  };
}

export function normalizeParticipant(
  raw: RawParticipant | Record<string, unknown>
): Participant {
  const r = raw as RawParticipant;
  const role = r.role ?? "participant";
  return {
    id: String(r.id ?? r.participant_id ?? ""),
    meeting_code: r.meeting_code,
    name: r.name ?? r.display_name ?? "Guest",
    is_host: r.is_host !== undefined ? Boolean(r.is_host) : role === "host",
    is_muted: Boolean(r.is_muted),
    is_camera_off:
      r.is_camera_off !== undefined
        ? Boolean(r.is_camera_off)
        : r.is_video_on !== undefined
          ? !r.is_video_on
          : false,
    is_screen_sharing: Boolean(r.is_screen_sharing),
    is_waiting: Boolean(r.is_waiting),
    allow_multi_pin: Boolean(r.allow_multi_pin),
    joined_at: r.joined_at,
  };
}

export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string>;

  constructor(message: string, status: number, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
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
    credentials: "include",
    cache: "no-store",
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let fieldErrors: Record<string, string> = {};
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") {
        message = data.detail;
      } else if (typeof data?.message === "string") {
        message = data.message;
      } else if (data?.errors && typeof data.errors === "object") {
        fieldErrors = data.errors as Record<string, string>;
        message = Object.values(fieldErrors)[0] || message;
      }
    } catch {
      // Fallback to HTTP status message if body is not JSON
    }
    throw new ApiError(message, res.status, fieldErrors);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export function checkHealth(): Promise<{ status: string }> {
  return request<{ status: string }>("/api/health");
}

export function getProfile(): Promise<UserProfile> {
  return request<UserProfile>("/api/profile");
}

export function updateProfile(name: string): Promise<UserProfile> {
  return request<UserProfile>("/api/profile", {
    method: "PUT",
    body: JSON.stringify({ name }),
  });
}

export function getCurrentAccount(): Promise<AuthAccount> {
  return request<AuthAccount>("/api/auth/me");
}

export function continueAsDefault(): Promise<AuthAccount> {
  return request<AuthAccount>("/api/auth/default", { method: "POST" });
}

export function signIn(email: string, password: string): Promise<AuthAccount> {
  return request<AuthAccount>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function signUp(name: string, email: string, password: string, passwordConfirm: string): Promise<AuthAccount> {
  return request<AuthAccount>("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify({ name, email, password, password_confirm: passwordConfirm }),
  });
}

export function signOut(): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>("/api/auth/logout", { method: "POST" });
}

export function getMeetingChatHistory(
  code: string,
  participantId?: string,
  limit = 50,
  offset = 0,
  participantToken?: string,
): Promise<ChatHistoryResponse> {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  return request<ChatHistoryResponse>(`/api/meetings/${encodeURIComponent(code)}/chat?${query}`, {
    headers: participantId ? {
      "X-Participant-Id": participantId,
      ...(participantToken ? { "X-Participant-Token": participantToken } : {}),
    } : undefined,
  });
}

export function listChatConversations(): Promise<ChatConversation[]> {
  return request<ChatConversation[]>("/api/meetings/chat/conversations");
}

export async function listMeetings(): Promise<Meeting[]> {
  const data = await request<
    | RawMeeting[]
    | { meetings?: RawMeeting[]; upcoming?: RawMeeting[]; recent?: RawMeeting[] }
  >("/api/meetings");
  if (Array.isArray(data)) {
    return data.map(normalizeMeeting);
  }
  if (Array.isArray(data.meetings)) {
    return data.meetings.map(normalizeMeeting);
  }
  return [...(data.upcoming ?? []), ...(data.recent ?? [])].map(normalizeMeeting);
}

export async function createMeeting(payload: CreateMeetingRequest): Promise<Meeting> {
  const data = await request<RawMeeting>("/api/meetings", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return normalizeMeeting(data);
}

export async function updateMeeting(
  code: string,
  payload: CreateMeetingRequest
): Promise<Meeting> {
  const hostToken =
    typeof window !== "undefined" ? window.sessionStorage.getItem(`zoom_host_token_${code}`) : null;
  const data = await request<RawMeeting>(`/api/meetings/${encodeURIComponent(code)}`, {
    method: "PUT",
    headers: hostToken ? { "X-Host-Token": hostToken } : undefined,
    body: JSON.stringify(payload),
  });
  return normalizeMeeting(data);
}

export async function getMeeting(code: string): Promise<Meeting> {
  const data = await request<RawMeeting | { meeting: RawMeeting }>(
    `/api/meetings/${encodeURIComponent(code)}`
  );
  const raw = "meeting" in data && data.meeting ? data.meeting : (data as RawMeeting);
  return normalizeMeeting(raw);
}

export async function getMeetingPasscode(code: string): Promise<string | null> {
  const hostToken =
    typeof window !== "undefined" ? window.sessionStorage.getItem(`zoom_host_token_${code}`) : null;
  try {
    const data = await request<{ passcode: string | null }>(
      `/api/meetings/${encodeURIComponent(code)}/passcode`,
      { headers: hostToken ? { "X-Host-Token": hostToken } : undefined }
    );
    return data.passcode;
  } catch {
    return null;
  }
}

export function deleteMeeting(code: string, hostToken?: string | null): Promise<void> {
  return request<void>(`/api/meetings/${encodeURIComponent(code)}`, {
    method: "DELETE",
    headers: hostToken ? { "X-Host-Token": hostToken } : undefined,
  });
}

export async function joinMeeting(
  code: string,
  payload: JoinMeetingRequest
): Promise<JoinMeetingResponse> {
  const data = await request<{
    meeting: RawMeeting;
    participant?: RawParticipant;
    participant_id?: string;
    participant_token?: string;
    host_token?: string | null;
    role?: string;
    participants?: RawParticipant[];
    livekit_url?: string | null;
    livekit_token?: string | null;
  }>(`/api/meetings/${encodeURIComponent(code)}/join`, {
    method: "POST",
    body: JSON.stringify({
      display_name: payload.name,
      is_host: payload.is_host ?? false,
      ...(payload.host_token ? { host_token: payload.host_token } : {}),
      ...(payload.passcode ? { passcode: payload.passcode } : {}),
      ...(payload.participant_id ? { participant_id: payload.participant_id } : {}),
      ...(payload.participant_token ? { participant_token: payload.participant_token } : {}),
      ...(payload.occurrence_at ? { occurrence_at: payload.occurrence_at } : {}),
      is_muted: payload.is_muted ?? false,
      is_video_on: !(payload.is_camera_off ?? false),
    }),
  });

  const meeting = normalizeMeeting(data.meeting);
  const participants = (data.participants ?? []).map(normalizeParticipant);
  const participant = data.participant
    ? normalizeParticipant(data.participant)
    : participants.find((p) => p.id === data.participant_id) ??
      normalizeParticipant({
        id: data.participant_id ?? "",
        name: payload.name,
        role: data.role ?? "participant",
        is_muted: payload.is_muted ?? false,
        is_camera_off: payload.is_camera_off ?? false,
      });

  return {
    meeting,
    participant,
    participant_token: data.participant_token ?? "",
    host_token: data.host_token ?? null,
    participants,
    livekit_url: data.livekit_url ?? null,
    livekit_token: data.livekit_token ?? null,
  };
}

export async function getWaitingRoom(
  code: string,
  participantId: string,
  participantToken: string,
): Promise<Participant[]> {
  const data = await request<RawParticipant[]>(
    `/api/meetings/${encodeURIComponent(code)}/waiting-room`,
    { headers: { "X-Participant-Id": participantId, "X-Participant-Token": participantToken } }
  );
  return data.map(normalizeParticipant);
}

export async function getWaitingRoomStatus(
  code: string,
  participantId: string,
  participantToken: string,
): Promise<WaitingRoomStatus> {
  const data = await request<{ status: WaitingRoomStatus }>(
    `/api/meetings/${encodeURIComponent(code)}/waiting-room/status`,
    { headers: { "X-Participant-Id": participantId, "X-Participant-Token": participantToken } }
  );
  return data.status;
}

export function leaveMeeting(code: string, participantId: string, participantToken: string): Promise<void> {
  return request<void>(`/api/meetings/${encodeURIComponent(code)}/leave`, {
    method: "POST",
    headers: {
      "X-Participant-Id": participantId,
      "X-Participant-Token": participantToken,
    },
    body: JSON.stringify({ participant_id: participantId }),
  });
}

export function updateControls(
  code: string,
  participantId: string,
  payload: ControlPayload,
  participantToken: string,
): Promise<void> {
  return request<void>(`/api/meetings/${encodeURIComponent(code)}/controls`, {
    method: "PATCH",
    headers: {
      "X-Participant-Id": participantId,
      "X-Participant-Token": participantToken,
    },
    body: JSON.stringify(payload),
  });
}

export async function reportParticipant(
  code: string,
  participantId: string,
  participantToken: string,
  payload: {
    target_participant_id: string;
    reason: "disruptive" | "inappropriate" | "spam" | "other";
    details?: string;
  }
): Promise<void> {
  await request(`/api/meetings/${encodeURIComponent(code)}/reports`, {
    method: "POST",
    headers: { "X-Participant-Id": participantId, "X-Participant-Token": participantToken },
    body: JSON.stringify(payload),
  });
}

export function endMeeting(code: string, participantId: string, participantToken: string): Promise<void> {
  return updateControls(code, participantId, { action: "end" }, participantToken);
}
