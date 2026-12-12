export type MeetingStatus = "scheduled" | "active" | "ended";

export interface Meeting {
  id: string;
  code: string;
  title: string;
  host_name?: string;
  scheduled_at?: string | null;
  duration_minutes?: number;
  status: MeetingStatus;
  created_at?: string;
  ended_at?: string | null;
  participant_count?: number;
  host_token?: string | null;
}

export interface Participant {
  id: string;
  meeting_code?: string;
  name: string;
  is_host: boolean;
  is_muted: boolean;
  is_camera_off: boolean;
  is_screen_sharing?: boolean;
  joined_at?: string;
}

export interface CreateMeetingRequest {
  title: string;
  host_name?: string;
  scheduled_at?: string | null;
  duration_minutes?: number;
  is_instant?: boolean;
}

export interface JoinMeetingRequest {
  name: string;
  is_host?: boolean;
  host_token?: string | null;
  is_muted?: boolean;
  is_camera_off?: boolean;
  participant_id?: string;
}

export interface JoinMeetingResponse {
  meeting: Meeting;
  participant: Participant;
  participants?: Participant[];
  livekit_url?: string | null;
  livekit_token?: string | null;
}

export type ControlAction =
  | "toggle_mute"
  | "toggle_video"
  | "mute_all"
  | "remove"
  | "end"
  | "ask_unmute";

export interface ControlPayload {
  action: ControlAction;
  target_participant_id?: string;
}

export type WSMessageType =
  | "peers"
  | "peer-joined"
  | "peer-left"
  | "offer"
  | "answer"
  | "ice-candidate"
  | "participant-updated"
  | "force-mute"
  | "ask-unmute"
  | "removed"
  | "meeting-ended"
  | "ping"
  | "pong";

export interface WSMessage {
  type: WSMessageType;
  from?: string;
  from_id?: string;
  to?: string;
  target_id?: string;
  participant_id?: string;
  participant?: Participant | Record<string, unknown>;
  peers?: Array<string | Participant | Record<string, unknown>>;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  reason?: string;
}
