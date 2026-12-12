"use client";

import React, { useState } from "react";
import {
  MicOffIcon,
  MicOnIcon,
  ParticipantsIcon,
  ShareScreenIcon,
  VideoOffIcon,
  VideoOnIcon,
} from "@/components/Icons";
import styles from "./ControlBar.module.css";

interface ControlBarProps {
  isMuted: boolean;
  isCameraOff: boolean;
  isScreenSharing: boolean;
  isParticipantsOpen: boolean;
  participantCount: number;
  isHost: boolean;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleParticipants: () => void;
  onToggleScreenShare: () => void;
  onLeaveMeeting: () => void;
  onEndMeetingForAll: () => void;
}

export function ControlBar({
  isMuted,
  isCameraOff,
  isScreenSharing,
  isParticipantsOpen,
  participantCount,
  isHost,
  onToggleMic,
  onToggleCamera,
  onToggleParticipants,
  onToggleScreenShare,
  onLeaveMeeting,
  onEndMeetingForAll,
}: ControlBarProps) {
  const [showLeavePopover, setShowLeavePopover] = useState(false);

  return (
    <footer className={styles.bar}>
      <div className={styles.leftSpacer} aria-hidden="true" />

      <div className={styles.centerGroup}>
        <button
          type="button"
          className={styles.ctrlBtn}
          onClick={onToggleMic}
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
          className={styles.ctrlBtn}
          onClick={onToggleCamera}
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
          className={`${styles.ctrlBtn} ${isParticipantsOpen ? styles.ctrlBtnActive : ""}`}
          onClick={onToggleParticipants}
        >
          <ParticipantsIcon size={20} />
          <span className={styles.countBadge}>{participantCount}</span>
          <span className={styles.ctrlLabel}>Participants</span>
        </button>

        <button
          type="button"
          className={`${styles.ctrlBtn} ${isScreenSharing ? styles.ctrlBtnSharing : ""}`}
          onClick={onToggleScreenShare}
        >
          <ShareScreenIcon size={20} />
          <span className={styles.ctrlLabel}>
            {isScreenSharing ? "Stop Share" : "Share Screen"}
          </span>
        </button>
      </div>

      <div className={styles.leaveWrap}>
        <button
          type="button"
          className={styles.leaveBtn}
          onClick={() => setShowLeavePopover((v) => !v)}
        >
          {isHost ? "End" : "Leave"}
        </button>

        {showLeavePopover && (
          <div className={styles.popover} role="dialog" aria-label="Leave meeting options">
            {isHost && (
              <button
                type="button"
                className={styles.popoverBtnDanger}
                onClick={() => {
                  setShowLeavePopover(false);
                  onEndMeetingForAll();
                }}
              >
                End Meeting for All
              </button>
            )}
            <button
              type="button"
              className={isHost ? styles.popoverBtnSecondary : styles.popoverBtnDanger}
              onClick={() => {
                setShowLeavePopover(false);
                onLeaveMeeting();
              }}
            >
              Leave Meeting
            </button>
            <button
              type="button"
              className={styles.popoverBtnSecondary}
              onClick={() => setShowLeavePopover(false)}
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </footer>
  );
}
