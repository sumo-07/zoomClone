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
  is_muted?: boolean;
  is_camera_off?: boolean;
  participant_id?: string;
}

export interface JoinMeetingResponse {
  meeting: Meeting;
  participant: Participant;
  participants?: Participant[];
}

export type ControlAction =
  | "mute"
  | "unmute"
  | "mute_all"
  | "ask_unmute"
  | "remove"
  | "end_meeting"
  | "camera_off"
  | "camera_on"
  | "screen_share_start"
  | "screen_share_stop";

export interface ControlPayload {
  action?: ControlAction;
  target_participant_id?: string;
  is_muted?: boolean;
  is_camera_off?: boolean;
  is_screen_sharing?: boolean;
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
