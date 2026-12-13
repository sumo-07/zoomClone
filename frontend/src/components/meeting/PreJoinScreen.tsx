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
  requiresPasscode: boolean;
  initialPasscode?: string;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onRequestMedia: () => Promise<void>;
  onContinueWithoutMedia: () => void;
  onJoin: (displayName: string, passcode: string) => void;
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
  requiresPasscode,
  initialPasscode,
  onToggleMic,
  onToggleCamera,
  onRequestMedia,
  onContinueWithoutMedia,
  onJoin,
}: PreJoinScreenProps) {
  const [name, setName] = useState(initialName);
  const [hasEditedName, setHasEditedName] = useState(false);
  const [passcode, setPasscode] = useState(initialPasscode ?? "");
  const [showPermissionPrompt, setShowPermissionPrompt] = useState(true);
  const [requestingMedia, setRequestingMedia] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (initialName && !hasEditedName && !name) {
      setName(initialName);
    }
  }, [initialName, hasEditedName, name]);

  useEffect(() => {
    const el = videoRef.current;
    if (el && stream && el.srcObject !== stream) {
      el.srcObject = stream;
    }
  }, [stream, isCameraOff]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onJoin(name.trim() || "Guest", passcode);
  };

  const showVideo = Boolean(stream && hasVideoTrack && !isCameraOff);

  const handleAllowMedia = async () => {
    setRequestingMedia(true);
    await onRequestMedia();
    setRequestingMedia(false);
    setShowPermissionPrompt(false);
  };

  return (
    <div className={styles.wrapper}>
      {showPermissionPrompt && (
        <div className={styles.permissionBackdrop} role="presentation">
          <section className={styles.permissionDialog} role="dialog" aria-modal="true" aria-labelledby="media-prompt-title">
            <div className={styles.permissionIllustration} aria-hidden="true">
              <span className={styles.illustrationVideo}><VideoOnIcon size={32} /></span>
              <span className={styles.illustrationMic}><MicOnIcon size={23} /></span>
              <span className={styles.illustrationPeople}>●　●　●<br />●　●　●</span>
            </div>
            <h2 id="media-prompt-title" className={styles.permissionTitle}>Do you want people to see you in the meeting?</h2>
            <p className={styles.permissionDescription}>You can still turn off your microphone and camera anytime in the meeting.</p>
            <button type="button" className={styles.permissionPrimary} onClick={() => void handleAllowMedia()} disabled={requestingMedia}>
              <VideoOnIcon size={17} />
              {requestingMedia ? "Requesting access..." : "Use microphone and camera"}
            </button>
            <button type="button" className={styles.permissionSecondary} onClick={() => {
              onContinueWithoutMedia();
              setShowPermissionPrompt(false);
            }}>
              Continue without microphone and camera
            </button>
          </section>
        </div>
      )}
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
              onChange={(e) => {
                setHasEditedName(true);
                setName(e.target.value);
              }}
              required
            />
          </div>

          {requiresPasscode && (
            <div className="formGroup">
              <label htmlFor="prejoin-passcode" className={styles.labelDark}>Meeting passcode</label>
              <input id="prejoin-passcode" type="password" className="formInputDark" value={passcode} onChange={(e) => setPasscode(e.target.value)} required autoComplete="current-password" />
            </div>
          )}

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
