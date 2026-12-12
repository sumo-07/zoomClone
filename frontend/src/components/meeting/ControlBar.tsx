"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckIcon,
  ChevronUpIcon,
  CopyIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  GalleryViewIcon,
  HostToolsIcon,
  MicOffIcon,
  MicOnIcon,
  MoreDotsIcon,
  ParticipantsIcon,
  ShareScreenIcon,
  SpeakerViewIcon,
  VideoOffIcon,
  VideoOnIcon,
} from "@/components/Icons";
import { copyInviteLink } from "@/lib/meeting";
import type { VideoViewMode } from "./MeetingTopBar";
import styles from "./ControlBar.module.css";

type PopoverKind =
  | "audio"
  | "video"
  | "participants"
  | "share"
  | "host"
  | "more"
  | "leave"
  | null;

interface ControlBarProps {
  meetingCode: string;
  isMuted: boolean;
  isCameraOff: boolean;
  isScreenSharing: boolean;
  isParticipantsOpen: boolean;
  participantCount: number;
  isHost: boolean;
  isVisible: boolean;
  disabled?: boolean;
  viewMode: VideoViewMode;
  onChangeViewMode: (mode: VideoViewMode) => void;
  hideSelfView: boolean;
  onToggleHideSelfView: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleParticipants: () => void;
  onToggleScreenShare: () => void;
  onMuteAll: () => void;
  onLeaveMeeting: () => void;
  onEndMeetingForAll: () => void;
  onPopoverOpenChange?: (open: boolean) => void;
}

export function ControlBar({
  meetingCode,
  isMuted,
  isCameraOff,
  isScreenSharing,
  isParticipantsOpen,
  participantCount,
  isHost,
  isVisible,
  disabled = false,
  viewMode,
  onChangeViewMode,
  hideSelfView,
  onToggleHideSelfView,
  onToggleMic,
  onToggleCamera,
  onToggleParticipants,
  onToggleScreenShare,
  onMuteAll,
  onLeaveMeeting,
  onEndMeetingForAll,
  onPopoverOpenChange,
}: ControlBarProps) {
  const [openPopover, setOpenPopover] = useState<PopoverKind>(null);
  const [copied, setCopied] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const barRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  useEffect(() => {
    if (disabled) {
      setOpenPopover(null);
    }
  }, [disabled]);

  useEffect(() => {
    onPopoverOpenChange?.(openPopover !== null);
  }, [openPopover, onPopoverOpenChange]);

  useEffect(() => {
    if (!openPopover) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenPopover(null);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openPopover]);

  const togglePopover = (kind: Exclude<PopoverKind, null>) => {
    if (disabled) return;
    setOpenPopover((prev) => (prev === kind ? null : kind));
  };

  const handleCopyInvite = async () => {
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
    <footer
      ref={barRef}
      className={`${styles.bar} ${!isVisible ? styles.barHidden : ""} ${disabled ? styles.barDisabled : ""}`}
      aria-disabled={disabled}
    >
      <div className={styles.leftGroup}>
        <div className={styles.splitControl}>
          <button
            type="button"
            className={styles.splitMain}
            onClick={onToggleMic}
            disabled={disabled}
            aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
          >
            {isMuted ? (
              <MicOffIcon size={20} className={styles.ctrlBtnDangerIcon} />
            ) : (
              <MicOnIcon size={20} />
            )}
            <span className={styles.ctrlLabel}>
              {isMuted ? "Unmute" : "Mute"}
            </span>
          </button>
          <button
            type="button"
            className={styles.splitCaret}
            onClick={() => togglePopover("audio")}
            disabled={disabled}
            aria-label="Audio settings"
            aria-expanded={openPopover === "audio"}
          >
            <ChevronUpIcon size={12} />
          </button>

          {openPopover === "audio" && (
            <div className={styles.popover} role="menu" aria-label="Audio options">
              <div className={styles.popoverHeader}>Audio</div>
              <button
                type="button"
                role="menuitem"
                className={styles.popoverItem}
                onClick={() => {
                  onToggleMic();
                  setOpenPopover(null);
                }}
              >
                <span>{isMuted ? "Unmute Microphone" : "Mute Microphone"}</span>
              </button>
              <div className={styles.popoverMeta}>
                Status: {isMuted ? "Muted" : "Active"}
              </div>
            </div>
          )}
        </div>

        <div className={styles.splitControl}>
          <button
            type="button"
            className={styles.splitMain}
            onClick={onToggleCamera}
            disabled={disabled}
            aria-label={isCameraOff ? "Start video" : "Stop video"}
          >
            {isCameraOff ? (
              <VideoOffIcon size={20} className={styles.ctrlBtnDangerIcon} />
            ) : (
              <VideoOnIcon size={20} />
            )}
            <span className={styles.ctrlLabel}>
              {isCameraOff ? "Start Video" : "Stop Video"}
            </span>
          </button>
          <button
            type="button"
            className={styles.splitCaret}
            onClick={() => togglePopover("video")}
            disabled={disabled}
            aria-label="Video settings"
            aria-expanded={openPopover === "video"}
          >
            <ChevronUpIcon size={12} />
          </button>

          {openPopover === "video" && (
            <div className={styles.popover} role="menu" aria-label="Video options">
              <div className={styles.popoverHeader}>Video</div>
              <button
                type="button"
                role="menuitem"
                className={styles.popoverItem}
                onClick={() => {
                  onToggleCamera();
                  setOpenPopover(null);
                }}
              >
                <span>{isCameraOff ? "Start Video" : "Stop Video"}</span>
              </button>
              <div className={styles.popoverMeta}>
                Camera: {isCameraOff ? "Off" : "On"}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className={styles.centerGroup}>
        <div
          className={`${styles.splitControl} ${isParticipantsOpen ? styles.splitControlActive : ""}`}
        >
          <button
            type="button"
            className={`${styles.splitMain} ${styles.splitMainParticipants}`}
            onClick={onToggleParticipants}
            disabled={disabled}
            aria-label="Toggle participants panel"
            aria-pressed={isParticipantsOpen}
          >
            <ParticipantsIcon size={20} />
            <span className={styles.countBadge}>{participantCount}</span>
            <span className={styles.ctrlLabel}>Participants</span>
          </button>
          <button
            type="button"
            className={styles.splitCaret}
            onClick={() => togglePopover("participants")}
            disabled={disabled}
            aria-label="Participants options"
            aria-expanded={openPopover === "participants"}
          >
            <ChevronUpIcon size={12} />
          </button>

          {openPopover === "participants" && (
            <div
              className={styles.popover}
              role="menu"
              aria-label="Participants options"
            >
              <div className={styles.popoverHeader}>Participants</div>
              <button
                type="button"
                role="menuitem"
                className={styles.popoverItem}
                onClick={() => {
                  onToggleParticipants();
                  setOpenPopover(null);
                }}
              >
                <span>
                  {isParticipantsOpen
                    ? "Close Participants Panel"
                    : "Open Participants Panel"}
                </span>
              </button>
              {isHost && (
                <button
                  type="button"
                  role="menuitem"
                  className={styles.popoverItem}
                  onClick={() => {
                    onMuteAll();
                    setOpenPopover(null);
                  }}
                >
                  <span>Mute All Participants</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div
          className={`${styles.splitControl} ${isScreenSharing ? styles.splitControlSharing : ""}`}
        >
          <button
            type="button"
            className={`${styles.splitMain} ${styles.splitMainShare}`}
            onClick={onToggleScreenShare}
            disabled={disabled}
            aria-label={isScreenSharing ? "Stop screen share" : "Share screen"}
          >
            <ShareScreenIcon
              size={20}
              className={styles.ctrlBtnGreenIcon}
            />
            <span className={styles.ctrlLabel}>
              {isScreenSharing ? "Stop Share" : "Share"}
            </span>
          </button>
          <button
            type="button"
            className={styles.splitCaret}
            onClick={() => togglePopover("share")}
            disabled={disabled}
            aria-label="Share screen options"
            aria-expanded={openPopover === "share"}
          >
            <ChevronUpIcon size={12} />
          </button>

          {openPopover === "share" && (
            <div className={styles.popover} role="menu" aria-label="Share options">
              <div className={styles.popoverHeader}>Screen Share</div>
              <button
                type="button"
                role="menuitem"
                className={styles.popoverItem}
                onClick={() => {
                  onToggleScreenShare();
                  setOpenPopover(null);
                }}
              >
                <span>
                  {isScreenSharing ? "Stop Sharing Screen" : "Share Screen"}
                </span>
              </button>
            </div>
          )}
        </div>

        {isHost && (
          <div className={styles.hostToolsWrap}>
            <button
              type="button"
              className={`${styles.hostToolsBtn} ${openPopover === "host" ? styles.hostToolsBtnActive : ""}`}
              onClick={() => togglePopover("host")}
              disabled={disabled}
              aria-expanded={openPopover === "host"}
              aria-label="Host tools"
            >
              <HostToolsIcon size={20} />
              <span className={styles.ctrlLabel}>Host tools</span>
            </button>

            {openPopover === "host" && (
              <div className={styles.popover} role="menu" aria-label="Host tools">
                <div className={styles.popoverHeader}>Host Controls</div>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.popoverItem}
                  onClick={() => {
                    onMuteAll();
                    setOpenPopover(null);
                  }}
                >
                  <span>Mute All</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.popoverItem}
                  onClick={() => {
                    onToggleParticipants();
                    setOpenPopover(null);
                  }}
                >
                  <span>
                    {isParticipantsOpen
                      ? "Hide Participants"
                      : "Manage Participants"}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.popoverBtnDanger}
                  onClick={() => {
                    setOpenPopover(null);
                    onEndMeetingForAll();
                  }}
                >
                  End Meeting for All
                </button>
              </div>
            )}
          </div>
        )}

        <div className={styles.moreWrap}>
          <button
            type="button"
            className={`${styles.moreBtn} ${openPopover === "more" ? styles.moreBtnActive : ""}`}
            onClick={() => togglePopover("more")}
            disabled={disabled}
            aria-expanded={openPopover === "more"}
            aria-haspopup="menu"
            aria-label="More options"
          >
            <MoreDotsIcon size={20} />
            <span className={styles.ctrlLabel}>More</span>
          </button>

          {openPopover === "more" && (
            <div className={`${styles.popover} ${styles.moreMenu}`} role="menu" aria-label="More options">
              <button
                type="button"
                role="menuitem"
                className={styles.popoverItem}
                onClick={() => {
                  void handleCopyInvite();
                }}
              >
                <span className={styles.moreMenuItemLeft}>
                  {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                  <span>{copied ? "Copied Invite Link!" : "Copy Invite Link"}</span>
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                className={styles.popoverItem}
                onClick={() => {
                  onChangeViewMode(viewMode === "gallery" ? "speaker" : "gallery");
                  setOpenPopover(null);
                }}
              >
                <span className={styles.moreMenuItemLeft}>
                  {viewMode === "gallery" ? (
                    <SpeakerViewIcon size={14} />
                  ) : (
                    <GalleryViewIcon size={14} />
                  )}
                  <span>
                    {viewMode === "gallery" ? "Speaker View" : "Gallery View"}
                  </span>
                </span>
                <span className={styles.moreMenuHint}>
                  {viewMode === "gallery" ? "Gallery" : "Speaker"}
                </span>
              </button>

              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={hideSelfView}
                className={styles.popoverItem}
                onClick={() => {
                  onToggleHideSelfView();
                  setOpenPopover(null);
                }}
              >
                <span className={styles.moreMenuItemLeft}>
                  <span>Hide Self View</span>
                </span>
                {hideSelfView && <CheckIcon size={14} />}
              </button>

              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={isFullscreen}
                className={styles.popoverItem}
                onClick={() => {
                  void handleToggleFullscreen();
                  setOpenPopover(null);
                }}
              >
                <span className={styles.moreMenuItemLeft}>
                  {isFullscreen ? (
                    <ExitFullscreenIcon size={14} />
                  ) : (
                    <FullscreenIcon size={14} />
                  )}
                  <span>Fullscreen</span>
                </span>
                {isFullscreen && <CheckIcon size={14} />}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className={styles.leaveWrap}>
        <button
          type="button"
          className={
            isHost && openPopover === "leave"
              ? styles.leaveBtnCancel
              : styles.leaveBtn
          }
          onClick={() => togglePopover("leave")}
          disabled={disabled}
          aria-expanded={openPopover === "leave"}
        >
          {isHost ? (openPopover === "leave" ? "Cancel" : "End") : "Leave"}
        </button>

        {openPopover === "leave" && (
          <div
            className={`${styles.popover} ${styles.popoverRight} ${styles.leavePopover}`}
            role="dialog"
            aria-label="Leave meeting options"
          >
            {isHost ? (
              <>
                <button
                  type="button"
                  className={styles.leavePopoverDanger}
                  onClick={() => {
                    setOpenPopover(null);
                    onEndMeetingForAll();
                  }}
                >
                  End Meeting for All
                </button>
                <button
                  type="button"
                  className={styles.leavePopoverSecondary}
                  onClick={() => {
                    setOpenPopover(null);
                    onLeaveMeeting();
                  }}
                >
                  Leave Meeting
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={styles.leavePopoverDanger}
                  onClick={() => {
                    setOpenPopover(null);
                    onLeaveMeeting();
                  }}
                >
                  Leave Meeting
                </button>
                <button
                  type="button"
                  className={styles.leavePopoverSecondary}
                  onClick={() => setOpenPopover(null)}
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </footer>
  );
}
