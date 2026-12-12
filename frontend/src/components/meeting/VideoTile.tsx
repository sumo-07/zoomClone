"use client";

import React, { useEffect, useRef } from "react";
import { MicOffIcon } from "@/components/Icons";
import { getInitials } from "@/lib/meeting";
import type { Participant } from "@/types/meeting";
import styles from "./VideoTile.module.css";

interface VideoTileProps {
  participant: Participant;
  stream: MediaStream | null;
  isLocal: boolean;
  compact?: boolean;
  isActiveSpeaker?: boolean;
  onSelect?: () => void;
}

export function VideoTile({
  participant,
  stream,
  isLocal,
  compact = false,
  isActiveSpeaker = false,
  onSelect,
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const hasLiveVideoTrack = Boolean(
    stream && stream.getVideoTracks().some((t) => t.readyState === "live")
  );
  const showVideo =
    hasLiveVideoTrack &&
    (!participant.is_camera_off || Boolean(participant.is_screen_sharing));

  useEffect(() => {
    const el = videoRef.current;
    if (el && stream) {
      el.srcObject = stream;
    }
  }, [stream, showVideo]);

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
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={tileClasses}
      onClick={onSelect}
      role={onSelect ? "button" : undefined}
      tabIndex={onSelect ? 0 : undefined}
      onKeyDown={
        onSelect
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect();
              }
            }
          : undefined
      }
    >
      {showVideo ? (
        <video
          ref={videoRef}
          className={videoClasses}
          autoPlay
          muted={isLocal}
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

      {participant.is_screen_sharing && !compact && (
        <span className={styles.sharingTag}>Sharing Screen</span>
      )}

      <div
        className={`${styles.namePill} ${compact ? styles.namePillCompact : ""}`}
      >
        {participant.is_muted && (
          <MicOffIcon size={compact ? 12 : 14} className={styles.micOffIcon} />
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
}
