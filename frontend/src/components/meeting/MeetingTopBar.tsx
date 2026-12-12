"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckIcon,
  CopyIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  GalleryViewIcon,
  InfoIcon,
  ShieldIcon,
  SpeakerViewIcon,
} from "@/components/Icons";
import { copyInviteLink, formatMeetingCode } from "@/lib/meeting";
import styles from "./MeetingTopBar.module.css";

export type VideoViewMode = "gallery" | "speaker";

interface MeetingTopBarProps {
  title: string;
  meetingCode: string;
  hostName?: string;
  isReconnecting: boolean;
  isVisible: boolean;
  viewMode: VideoViewMode;
  onToggleViewMode: () => void;
  onPopoverOpenChange?: (open: boolean) => void;
}

export function MeetingTopBar({
  title,
  meetingCode,
  hostName,
  isReconnecting,
  isVisible,
  viewMode,
  onToggleViewMode,
  onPopoverOpenChange,
}: MeetingTopBarProps) {
  const [infoOpen, setInfoOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const leftRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  useEffect(() => {
    onPopoverOpenChange?.(infoOpen);
  }, [infoOpen, onPopoverOpenChange]);

  useEffect(() => {
    if (!infoOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (leftRef.current && !leftRef.current.contains(e.target as Node)) {
        setInfoOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setInfoOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [infoOpen]);

  const handleCopy = async () => {
    const ok = await copyInviteLink(meetingCode);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen permission errors
    }
  };

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const secs = String(elapsedSec % 60).padStart(2, "0");

  return (
    <header
      className={`${styles.topBar} ${!isVisible ? styles.topBarHidden : ""}`}
    >
      <div className={styles.left} ref={leftRef}>
        <button
          type="button"
          className={`${styles.infoBtn} ${infoOpen ? styles.infoBtnActive : ""}`}
          onClick={() => setInfoOpen((prev) => !prev)}
          aria-expanded={infoOpen}
          aria-label="Meeting information"
          title="Meeting information"
        >
          <InfoIcon size={15} />
          <span className={styles.titleText}>{title}</span>
        </button>

        {infoOpen && (
          <div
            className={styles.infoPopover}
            role="dialog"
            aria-label="Meeting information"
          >
            <div className={styles.popoverTitle}>{title}</div>

            <div className={styles.popoverRows}>
              <div className={styles.popoverRow}>
                <span className={styles.popoverLabel}>Meeting ID</span>
                <span className={styles.popoverValueMono}>
                  {formatMeetingCode(meetingCode)}
                </span>
              </div>
              <div className={styles.popoverRow}>
                <span className={styles.popoverLabel}>Host</span>
                <span className={styles.popoverValue}>
                  {hostName || "Meeting Host"}
                </span>
              </div>
            </div>

            <button
              type="button"
              className={styles.copyInviteBtn}
              onClick={handleCopy}
            >
              {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
              <span>{copied ? "Copied Invite Link!" : "Copy Invite Link"}</span>
            </button>
          </div>
        )}
      </div>

      <div className={styles.center}>
        {isReconnecting && (
          <div className={styles.reconnectBanner} role="status">
            <span className={styles.reconnectDot} aria-hidden="true" />
            <span>Reconnecting...</span>
          </div>
        )}
      </div>

      <div className={styles.right}>
        <span className={styles.durationText} aria-label="Meeting duration">
          {mins}:{secs}
        </span>

        <span
          className={styles.shieldBadge}
          title="End-to-end WebRTC encrypted"
          aria-label="Encrypted meeting"
        >
          <ShieldIcon size={15} />
        </span>

        <button
          type="button"
          className={`${styles.iconBtn24} ${viewMode === "speaker" ? styles.iconBtn24Active : ""}`}
          onClick={onToggleViewMode}
          aria-label={
            viewMode === "gallery"
              ? "Switch to Speaker View"
              : "Switch to Gallery View"
          }
          title={
            viewMode === "gallery"
              ? "Switch to Speaker View"
              : "Switch to Gallery View"
          }
        >
          {viewMode === "gallery" ? (
            <SpeakerViewIcon size={16} />
          ) : (
            <GalleryViewIcon size={16} />
          )}
        </button>

        <button
          type="button"
          className={styles.iconBtn24}
          onClick={handleToggleFullscreen}
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
        >
          {isFullscreen ? (
            <ExitFullscreenIcon size={16} />
          ) : (
            <FullscreenIcon size={16} />
          )}
        </button>
      </div>
    </header>
  );
}
