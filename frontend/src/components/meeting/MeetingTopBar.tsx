"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckIcon,
  ChevronDownIcon,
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
  onChangeViewMode: (mode: VideoViewMode) => void;
  hideSelfView: boolean;
  onToggleHideSelfView: () => void;
  onPopoverOpenChange?: (open: boolean) => void;
}

function MeetingDurationTimer() {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const secs = String(elapsedSec % 60).padStart(2, "0");

  return (
    <span className={styles.durationText} aria-label="Meeting duration">
      {mins}:{secs}
    </span>
  );
}

export function MeetingTopBar({
  title,
  meetingCode,
  hostName,
  isReconnecting,
  isVisible,
  viewMode,
  onChangeViewMode,
  hideSelfView,
  onToggleHideSelfView,
  onPopoverOpenChange,
}: MeetingTopBarProps) {
  const [infoOpen, setInfoOpen] = useState(false);
  const [shieldOpen, setShieldOpen] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const leftRef = useRef<HTMLDivElement | null>(null);
  const shieldWrapRef = useRef<HTMLDivElement | null>(null);
  const viewWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  useEffect(() => {
    onPopoverOpenChange?.(infoOpen || shieldOpen || viewMenuOpen);
  }, [infoOpen, shieldOpen, viewMenuOpen, onPopoverOpenChange]);

  useEffect(() => {
    if (!infoOpen && !shieldOpen && !viewMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (infoOpen && leftRef.current && !leftRef.current.contains(target)) {
        setInfoOpen(false);
      }
      if (shieldOpen && shieldWrapRef.current && !shieldWrapRef.current.contains(target)) {
        setShieldOpen(false);
      }
      if (viewMenuOpen && viewWrapRef.current && !viewWrapRef.current.contains(target)) {
        setViewMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setInfoOpen(false);
        setShieldOpen(false);
        setViewMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [infoOpen, shieldOpen, viewMenuOpen]);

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
        <MeetingDurationTimer />

        <div className={styles.shieldWrap} ref={shieldWrapRef}>
          <button
            type="button"
            className={`${styles.shieldBtn} ${shieldOpen ? styles.shieldBtnActive : ""}`}
            onClick={() => {
              setShieldOpen((prev) => !prev);
              setViewMenuOpen(false);
            }}
            aria-expanded={shieldOpen}
            aria-label="Meeting encryption"
            title="Meeting encryption"
          >
            <ShieldIcon size={15} />
          </button>

          {shieldOpen && (
            <div
              className={styles.shieldPopover}
              role="dialog"
              aria-label="Meeting Encryption"
            >
              <div className={styles.shieldPopoverHeader}>
                <span className={styles.shieldPopoverIcon}>
                  <ShieldIcon size={16} />
                </span>
                <span className={styles.shieldPopoverTitle}>Meeting Encryption</span>
              </div>
              <p className={styles.shieldPopoverDesc}>
                Connected via encrypted LiveKit / WebRTC
              </p>
            </div>
          )}
        </div>

        <div className={styles.viewWrap} ref={viewWrapRef}>
          <button
            type="button"
            className={`${styles.viewBtn} ${viewMenuOpen ? styles.viewBtnActive : ""}`}
            onClick={() => setViewMenuOpen((prev) => !prev)}
            aria-expanded={viewMenuOpen}
            aria-haspopup="menu"
            aria-label="View"
            title="View"
          >
            {viewMode === "gallery" ? (
              <GalleryViewIcon size={15} />
            ) : (
              <SpeakerViewIcon size={15} />
            )}
            <span>View</span>
            <ChevronDownIcon size={12} />
          </button>

          {viewMenuOpen && (
            <div className={styles.viewMenu} role="menu" aria-label="View options">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={viewMode === "speaker"}
                className={styles.viewMenuItem}
                onClick={() => {
                  onChangeViewMode("speaker");
                  setViewMenuOpen(false);
                }}
              >
                <span className={styles.viewMenuItemLeft}>
                  <SpeakerViewIcon size={15} />
                  <span>Speaker View</span>
                </span>
                <span className={styles.viewMenuCheck}>
                  {viewMode === "speaker" && <CheckIcon size={14} />}
                </span>
              </button>

              <button
                type="button"
                role="menuitemradio"
                aria-checked={viewMode === "gallery"}
                className={styles.viewMenuItem}
                onClick={() => {
                  onChangeViewMode("gallery");
                  setViewMenuOpen(false);
                }}
              >
                <span className={styles.viewMenuItemLeft}>
                  <GalleryViewIcon size={15} />
                  <span>Gallery View</span>
                </span>
                <span className={styles.viewMenuCheck}>
                  {viewMode === "gallery" && <CheckIcon size={14} />}
                </span>
              </button>

              <div className={styles.viewMenuDivider} role="separator" />

              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={hideSelfView}
                className={styles.viewMenuItem}
                onClick={() => {
                  onToggleHideSelfView();
                  setViewMenuOpen(false);
                }}
              >
                <span className={styles.viewMenuItemLeft}>
                  <span>Hide Self View</span>
                </span>
                <span className={styles.viewMenuCheck}>
                  {hideSelfView && <CheckIcon size={14} />}
                </span>
              </button>

              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={isFullscreen}
                className={styles.viewMenuItem}
                onClick={() => {
                  void handleToggleFullscreen();
                  setViewMenuOpen(false);
                }}
              >
                <span className={styles.viewMenuItemLeft}>
                  {isFullscreen ? (
                    <ExitFullscreenIcon size={15} />
                  ) : (
                    <FullscreenIcon size={15} />
                  )}
                  <span>Fullscreen</span>
                </span>
                <span className={styles.viewMenuCheck}>
                  {isFullscreen && <CheckIcon size={14} />}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
