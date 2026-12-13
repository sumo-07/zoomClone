"use client";

import React, { useEffect, useRef } from "react";
import { FullscreenIcon, MicOffIcon, MicOnIcon } from "@/components/Icons";
import { getInitials } from "@/lib/meeting";
import type { Participant } from "@/types/meeting";
import styles from "./VideoTile.module.css";

interface VideoTileProps {
  participant: Participant;
  stream: MediaStream | null;
  isLocal: boolean;
  compact?: boolean;
  isActiveSpeaker?: boolean;
  onPin?: (participantId: string) => void;
  isPinned?: boolean;
  onFullscreen?: () => void;
}

export const VideoTile = React.memo(function VideoTile({
  participant,
  stream,
  isLocal,
  compact = false,
  isActiveSpeaker = false,
  onPin,
  isPinned = false,
  onFullscreen,
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const hasLiveVideoTrack = Boolean(
    stream && stream.getVideoTracks().some((t) => t.readyState === "live")
  );
  const showVideo =
    hasLiveVideoTrack &&
    (!participant.is_camera_off || Boolean(participant.is_screen_sharing));

  useEffect(() => {
    const el = videoRef.current;
    if (el && stream && el.srcObject !== stream) {
      el.srcObject = stream;
    }
  }, [stream, showVideo]);

  useEffect(() => {
    const el = audioRef.current;
    if (el && !isLocal && stream && el.srcObject !== stream) {
      el.srcObject = stream;
    }
  }, [isLocal, stream]);

  const videoClasses = [
    styles.video,
    isLocal && !participant.is_screen_sharing ? styles.videoMirrored : "",
    participant.is_screen_sharing ? styles.videoContain : "",
  ]
    .filter(Boolean)
    .join(" ");

  const tileClasses = [
    styles.tile,
    compact ? styles.tileCompact : "",
    isActiveSpeaker
      ? styles.tileActiveSpeaker
      : participant.is_host
        ? styles.tileHighlight
        : "",
    isPinned ? styles.tilePinned : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={tileClasses}
    >
      {showVideo ? (
        <video
          ref={videoRef}
          className={videoClasses}
          autoPlay
          muted
          playsInline
        />
      ) : (
        <div className={styles.avatarWrap}>
          <div
            className={`${styles.avatar} ${compact ? styles.avatarCompact : ""}`}
          >
            {getInitials(participant.name)}
          </div>
        </div>
      )}

      {!isLocal && stream && (
        <audio
          ref={audioRef}
          autoPlay
          playsInline
          muted={participant.is_muted}
        />
      )}

      {participant.is_screen_sharing && !compact && (
        <span className={styles.sharingTag}>Sharing Screen</span>
      )}

      {(onPin || onFullscreen) && (
        <div className={styles.tileActions}>
          {onPin && (
            <button
              type="button"
              className={`${styles.tileAction} ${isPinned ? styles.tileActionActive : ""}`}
              aria-label={isPinned ? `Unpin ${participant.name}` : `Pin ${participant.name}`}
              aria-pressed={isPinned}
              onClick={(event) => {
                event.stopPropagation();
                onPin(participant.id);
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m16 3 5 5-4 1-4 4 3 3-2 2-4-4-5 7 2-9-4-4 2-2 3 3 4-4 1-4Z" />
              </svg>
            </button>
          )}
          {onFullscreen && (
            <button
              type="button"
              className={styles.tileAction}
              aria-label="Fullscreen shared screen"
              title="Fullscreen shared screen"
              onClick={(event) => {
                event.stopPropagation();
                onFullscreen();
              }}
            >
              <FullscreenIcon size={15} />
            </button>
          )}
        </div>
      )}

      <div
        className={`${styles.namePill} ${compact ? styles.namePillCompact : ""}`}
      >
        {participant.is_muted ? (
          <MicOffIcon size={compact ? 14 : 16} className={styles.micOffIcon} />
        ) : (
          isActiveSpeaker && (
            <MicOnIcon size={compact ? 14 : 16} className={styles.micOnIcon} />
          )
        )}
        <span className={styles.nameText}>
          {participant.name}
          {isLocal ? " (You)" : ""}
        </span>
        {participant.is_host && !compact && (
          <span className={styles.hostTag}>Host</span>
        )}
      </div>
    </div>
  );
});
