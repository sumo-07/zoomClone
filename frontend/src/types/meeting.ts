export type MeetingStatus = "scheduled" | "active" | "ended";

export interface Meeting {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  timezone_name?: string;
  recurrence?: string;
  recurrence_type?: string;
  recurrence_interval?: number;
  recurrence_days?: Array<number | string> | null;
  recurrence_end_date?: string | null;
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
  duration_minutes?: number;
  status: MeetingStatus;
  is_instant?: boolean;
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
  is_waiting?: boolean;
  allow_multi_pin?: boolean;
  joined_at?: string;
}

export interface MeetingChatAttachment {
  id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
}

export interface MeetingChatMessage {
  id: string;
  meeting_id: string;
  sender_participant_id: string | null;
  sender_name: string;
  recipient_participant_id: string | null;
  body: string;
  created_at: string;
  attachments: MeetingChatAttachment[];
}

export interface ChatHistoryResponse {
  messages: MeetingChatMessage[];
  limit: number;
  offset: number;
  has_more: boolean;
}

export interface ChatConversation {
  meeting_code: string;
  meeting_title: string;
  meeting_status: string;
  participant_id: string | null;
  last_message: MeetingChatMessage;
}

export interface MeetingReaction {
  id: string;
  emoji: string;
  sender_participant_id: string;
  sender_name: string;
}

export interface CreateMeetingRequest {
  title: string;
  description?: string | null;
  timezone_name?: string;
  recurrence?: "never" | "daily" | "weekly" | "monthly";
  recurrence_count?: number;
  invitees?: string | null;
  passcode?: string | null;
  waiting_room?: boolean;
  host_video?: boolean;
  participant_video?: boolean;
  audio_type?: "computer" | "telephone" | "both";
  join_before_host_minutes?: number;
  mute_on_entry?: boolean;
  record_locally?: boolean;
  host_name?: string;
  scheduled_at?: string | null;
  duration_minutes?: number;
  is_instant?: boolean;
}

export interface JoinMeetingRequest {
  name: string;
  passcode?: string;
  is_host?: boolean;
  host_token?: string | null;
  is_muted?: boolean;
  is_camera_off?: boolean;
  participant_id?: string;
  participant_token?: string;
  occurrence_at?: string | null;
}

export interface JoinMeetingResponse {
  meeting: Meeting;
  participant: Participant;
  participant_token: string;
  host_token?: string | null;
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
  | "ask_start_video"
  | "admit"
  | "deny"
  | "rename"
  | "make_host"
  | "put_in_waiting_room"
  | "allow_multi_pin"
  | "set_waiting_room"
  | "set_meeting_lock"
  | "set_participant_permission"
  | "set_chat_permission";

export type ParticipantPermission = "unmute_self" | "start_video" | "chat" | "rename_self";

export type WaitingRoomStatus = "waiting" | "admitted" | "denied" | "ended" | "left";

export interface ControlPayload {
  action: ControlAction;
  target_participant_id?: string;
  display_name?: string;
  enabled?: boolean;
  permission_key?: ParticipantPermission;
  chat_permission?: "no_one" | "host_only" | "everyone_publicly" | "everyone_publicly_and_privately";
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
  | "force-unmute"
  | "force-video-state"
  | "ask-start-video"
  | "host-changed"
  | "moved-to-waiting-room"
  | "removed"
  | "meeting-ended"
  | "ping"
  | "pong"
  | "chat-message"
  | "chat-error"
  | "chat-settings-updated"
  | "meeting-settings-updated"
  | "reaction"
  | "screen-share";

export interface WSMessage {
  type: WSMessageType;
  from?: string;
  from_id?: string;
  to?: string;
  target_id?: string;
  participant_id?: string;
  display_name?: string;
  participant?: Participant | Record<string, unknown>;
  peers?: Array<string | Participant | Record<string, unknown>>;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  reason?: string;
  role?: string;
  host_token?: string;
  is_video_on?: boolean;
  message?: MeetingChatMessage | string;
  code?: string;
  chat_permission?: "no_one" | "host_only" | "everyone_publicly" | "everyone_publicly_and_privately";
  updated_by_name?: string;
  emoji?: string;
  sender_name?: string;
  id?: string;
  body?: string;
  recipient_participant_id?: string | null;
  sender_participant_id?: string;
  waiting_room?: boolean;
  is_locked?: boolean;
  participants_can_unmute?: boolean;
  participants_can_start_video?: boolean;
  participants_can_chat?: boolean;
  participants_can_rename_self?: boolean;
  is_screen_sharing?: boolean;
  screen_sharers?: string[];
}
