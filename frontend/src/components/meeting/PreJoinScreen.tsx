"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  MicOffIcon,
  MicOnIcon,
  VideoOffIcon,
  VideoOnIcon,
  ZoomLogoIcon,
} from "@/components/Icons";
import { formatMeetingCode, getInitials } from "@/lib/meeting";
import type { Meeting } from "@/types/meeting";
import styles from "./PreJoinScreen.module.css";

interface PreJoinScreenProps {
  meeting: Meeting | null;
  meetingCode: string;
  initialName: string;
  stream: MediaStream | null;
  isMuted: boolean;
  isCameraOff: boolean;
  hasVideoTrack: boolean;
  permissionError: string | null;
  isJoining: boolean;
  joinError: string | null;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onJoin: (displayName: string) => void;
}

export function PreJoinScreen({
  meeting,
  meetingCode,
  initialName,
  stream,
  isMuted,
  isCameraOff,
  hasVideoTrack,
  permissionError,
  isJoining,
  joinError,
  onToggleMic,
  onToggleCamera,
  onJoin,
}: PreJoinScreenProps) {
  const [name, setName] = useState(initialName);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (el && stream) {
      el.srcObject = stream;
    }
  }, [stream, isCameraOff]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onJoin(name.trim() || "Guest");
  };

  const showVideo = Boolean(stream && hasVideoTrack && !isCameraOff);

  return (
    <div className={styles.wrapper}>
      <form className={styles.card} onSubmit={handleSubmit}>
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <ZoomLogoIcon size={28} />
            <div className={styles.titleGroup}>
              <h1 className={styles.meetingTitle}>
                {meeting?.title || "Zoom Meeting"}
              </h1>
              <div className={styles.meetingId}>
                Meeting ID: {formatMeetingCode(meetingCode)}
              </div>
            </div>
          </div>
          {meeting?.status === "active" && (
            <span className="badge badgeGreen">Live</span>
          )}
        </div>

        <div className={styles.previewWrap}>
          {showVideo ? (
            <video
              ref={videoRef}
              className={styles.video}
              autoPlay
              muted
              playsInline
            />
          ) : (
            <div className={styles.avatarFallback}>
              <div className={styles.avatarCircle}>
                {getInitials(name || "Guest")}
              </div>
              <span className={styles.cameraOffLabel}>Camera is off</span>
            </div>
          )}

          <div className={styles.mediaOverlay}>
            <button
              type="button"
              className={`${styles.mediaBtn} ${isMuted ? styles.mediaBtnOff : ""}`}
              onClick={onToggleMic}
            >
              {isMuted ? <MicOffIcon size={16} /> : <MicOnIcon size={16} />}
              <span>{isMuted ? "Muted" : "Mute"}</span>
            </button>

            <button
              type="button"
              className={`${styles.mediaBtn} ${isCameraOff ? styles.mediaBtnOff : ""}`}
              onClick={onToggleCamera}
            >
              {isCameraOff ? <VideoOffIcon size={16} /> : <VideoOnIcon size={16} />}
              <span>{isCameraOff ? "Start Video" : "Stop Video"}</span>
            </button>
          </div>
        </div>

        {permissionError && (
          <div className={styles.permissionBanner}>{permissionError}</div>
        )}

        <div className={styles.formBody}>
          <div className="formGroup">
            <label htmlFor="prejoin-name" className={styles.labelDark}>
              Your Name
            </label>
            <input
              id="prejoin-name"
              type="text"
              className="formInputDark"
              placeholder="Enter your display name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          {joinError && <div className="formError">{joinError}</div>}

          <div className={styles.actionsRow}>
            <Link href="/" className={styles.backLink}>
              Back to Home
            </Link>
            <button
              type="submit"
              className={`btn btnPrimary ${styles.joinBtn}`}
              disabled={isJoining}
            >
              {isJoining ? "Joining..." : "Join"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
