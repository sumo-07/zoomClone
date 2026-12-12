"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ChevronUpIcon,
  HostToolsIcon,
  MicOffIcon,
  MicOnIcon,
  ParticipantsIcon,
  ShareScreenIcon,
  VideoOffIcon,
  VideoOnIcon,
} from "@/components/Icons";
import styles from "./ControlBar.module.css";

type PopoverKind =
  | "audio"
  | "video"
  | "participants"
  | "share"
  | "host"
  | "leave"
  | null;

interface ControlBarProps {
  isMuted: boolean;
  isCameraOff: boolean;
  isScreenSharing: boolean;
  isParticipantsOpen: boolean;
  participantCount: number;
  isHost: boolean;
  isVisible: boolean;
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
  isMuted,
  isCameraOff,
  isScreenSharing,
  isParticipantsOpen,
  participantCount,
  isHost,
  isVisible,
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
  const barRef = useRef<HTMLElement | null>(null);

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
    setOpenPopover((prev) => (prev === kind ? null : kind));
  };

  return (
    <footer
      ref={barRef}
      className={`${styles.bar} ${!isVisible ? styles.barHidden : ""}`}
    >
      <div className={styles.leftGroup}>
        <div className={styles.splitControl}>
          <button
            type="button"
            className={styles.splitMain}
            onClick={onToggleMic}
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
      </div>

      <div className={styles.leaveWrap}>
        <button
          type="button"
          className={styles.leaveBtn}
          onClick={() => togglePopover("leave")}
          aria-expanded={openPopover === "leave"}
        >
          {isHost ? "End" : "Leave"}
        </button>

        {openPopover === "leave" && (
          <div
            className={`${styles.popover} ${styles.popoverRight}`}
            role="dialog"
            aria-label="Leave meeting options"
          >
            {isHost && (
              <button
                type="button"
                className={styles.popoverBtnDanger}
                onClick={() => {
                  setOpenPopover(null);
                  onEndMeetingForAll();
                }}
              >
                End Meeting for All
              </button>
            )}
            <button
              type="button"
              className={
                isHost ? styles.popoverBtnSecondary : styles.popoverBtnDanger
              }
              onClick={() => {
                setOpenPopover(null);
                onLeaveMeeting();
              }}
            >
              Leave Meeting
            </button>
            <button
              type="button"
              className={styles.popoverBtnSecondary}
              onClick={() => setOpenPopover(null)}
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </footer>
  );
}
