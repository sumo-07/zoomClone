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
}

export function VideoTile({ participant, stream, isLocal }: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const hasLiveVideoTrack = Boolean(
    stream && stream.getVideoTracks().some((t) => t.readyState === "live")
  );
  const showVideo =
    hasLiveVideoTrack && (!participant.is_camera_off || Boolean(participant.is_screen_sharing));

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

  return (
    <div
      className={`${styles.tile} ${participant.is_host ? styles.tileHighlight : ""}`}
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
          <div className={styles.avatar}>{getInitials(participant.name)}</div>
        </div>
      )}

      {participant.is_screen_sharing && (
        <span className={styles.sharingTag}>Sharing Screen</span>
      )}

      <div className={styles.namePill}>
        {participant.is_muted && (
          <MicOffIcon size={14} className={styles.micOffIcon} />
        )}
        <span className={styles.nameText}>
          {participant.name}
          {isLocal ? " (You)" : ""}
        </span>
        {participant.is_host && <span className={styles.hostTag}>Host</span>}
      </div>
    </div>
  );
}
