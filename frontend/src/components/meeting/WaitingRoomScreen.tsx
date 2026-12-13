"use client";

import { useEffect, useRef } from "react";
import {
  CalendarIcon,
  ChatIcon,
  MicOffIcon,
  MicOnIcon,
  NotesIcon,
  ParticipantsIcon,
  SettingsIcon,
  ShareScreenIcon,
  VideoOffIcon,
  VideoOnIcon,
} from "@/components/Icons";
import type { Meeting, WaitingRoomStatus } from "@/types/meeting";
import styles from "./WaitingRoomScreen.module.css";

interface WaitingRoomScreenProps {
  meeting: Meeting;
  displayName: string;
  status: WaitingRoomStatus;
  stream: MediaStream | null;
  isMuted: boolean;
  isCameraOff: boolean;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onLeave: () => void;
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "G";
}

function scheduledLabel(meeting: Meeting): string {
  if (!meeting.scheduled_at) return "Meeting in progress";
  const date = new Date(meeting.scheduled_at);
  return `Scheduled: ${date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}

export function WaitingRoomScreen({
  meeting,
  displayName,
  status,
  stream,
  isMuted,
  isCameraOff,
  onToggleMic,
  onToggleCamera,
  onLeave,
}: WaitingRoomScreenProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const isWaiting = status === "waiting";
  const hostStatus = meeting.status === "active"
    ? "Host has joined. We’ve let them know you’re here."
    : "We’ve let the host know you’re here.";

  useEffect(() => {
    const el = videoRef.current;
    if (el && el.srcObject !== stream) {
      el.srcObject = stream;
    }
  }, [stream, isCameraOff]);

  return (
    <main className={styles.screen}>
      <div className={styles.layout}>
        <header className={styles.meetingHeader}>
          <div className={styles.preview}>
            {Boolean(stream?.getVideoTracks().length && !isCameraOff) ? (
              <video ref={videoRef} className={styles.video} autoPlay muted playsInline />
            ) : (
              <div className={styles.previewFallback} aria-label="Camera preview unavailable">
                <span>{initials(displayName)}</span>
              </div>
            )}
            <div className={styles.mediaControls}>
              <button type="button" className={isMuted ? styles.mediaButtonOff : styles.mediaButton} onClick={onToggleMic} aria-label={isMuted ? "Unmute microphone" : "Mute microphone"} title={isMuted ? "Unmute microphone" : "Mute microphone"}>
                {isMuted ? <MicOffIcon size={20} /> : <MicOnIcon size={20} />}
              </button>
              <button type="button" className={isCameraOff ? styles.mediaButtonOff : styles.mediaButton} onClick={onToggleCamera} aria-label={isCameraOff ? "Start video" : "Stop video"} title={isCameraOff ? "Start video" : "Stop video"}>
                {isCameraOff ? <VideoOffIcon size={20} /> : <VideoOnIcon size={20} />}
              </button>
            </div>
          </div>

          <div className={styles.meetingInfo}>
            <h1 className={styles.meetingTitle}>{meeting.title}</h1>
            <p className={styles.scheduleTime}>{scheduledLabel(meeting)}</p>
            <div className={styles.statusLine} aria-live="polite">
              <span>
                {isWaiting
                  ? hostStatus
                  : status === "admitted"
                    ? "You’ve been admitted. Joining the meeting…"
                    : status === "denied"
                      ? "The host didn’t admit you."
                      : status === "ended"
                        ? "This meeting has ended."
                        : "You left the waiting room."}
              </span>
              {(isWaiting || status === "admitted") && <span className={styles.spinner} aria-label="Waiting" />}
            </div>
            <button type="button" className={styles.exitButton} onClick={onLeave}>
              {isWaiting ? "Exit" : "Return to Home"}
              <span aria-hidden="true">↗</span>
            </button>
          </div>
        </header>

        <section className={styles.brandPanel} aria-label="Zoom Workplace">
          <div className={styles.brandTopBar} />
          <div className={styles.brandCenter}>
            <div className={styles.wordmark}><span className={styles.zoomWord}>zoom</span><span>Workplace</span></div>
            <div className={styles.productIcons} aria-hidden="true">
              <VideoOnIcon size={19} />
              <ChatIcon size={19} />
              <ParticipantsIcon size={19} />
              <CalendarIcon size={19} />
              <ShareScreenIcon size={19} />
              <NotesIcon size={19} />
              <SettingsIcon size={19} />
            </div>
          </div>
          <div className={styles.brandBottomBar} />
        </section>
      </div>
    </main>
  );
}
