"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckIcon,
  ChatIcon,
  CloseIcon,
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
import type { ParticipantPermission } from "@/types/meeting";
import type { VideoViewMode } from "./MeetingTopBar";
import styles from "./ControlBar.module.css";

type PopoverKind =
  | "audio"
  | "video"
  | "participants"
  | "share"
  | "reaction"
  | "host"
  | "more"
  | "leave"
  | null;

const PRIMARY_REACTIONS = [
  ["👏", "Clap"],
  ["👍", "Thumbs up"],
  ["😂", "Laugh"],
  ["😮", "Surprised"],
  ["❤️", "Heart"],
  ["🎉", "Celebrate"],
] as const;

const QUICK_REACTIONS = [
  ["✅", "Agree"],
  ["❌", "Disagree"],
  ["⏪", "Slow down"],
  ["⏩", "Speed up"],
] as const;

interface ControlBarProps {
  meetingCode: string;
  isMuted: boolean;
  isCameraOff: boolean;
  isScreenSharing: boolean;
  isParticipantsOpen: boolean;
  isChatOpen: boolean;
  chatUnreadCount: number;
  audioInputDevices: MediaDeviceInfo[];
  videoInputDevices: MediaDeviceInfo[];
  selectedAudioDeviceId: string;
  selectedVideoDeviceId: string;
  isWaitingRoomEnabled: boolean;
  isMeetingLocked: boolean;
  participantPermissions: Record<ParticipantPermission, boolean>;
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
  onToggleChat: () => void;
  onSendReaction: (emoji: string) => void;
  onSelectAudioInput: (deviceId: string) => void;
  onSelectVideoInput: (deviceId: string) => void;
  onFlipCamera?: () => void;
  onOpenDeviceMenu?: (kind: "audio" | "video") => void;
  onChangeMeetingSetting: (action: "set_waiting_room" | "set_meeting_lock" | "set_participant_permission", enabled: boolean, permissionKey?: ParticipantPermission) => void;
  onTurnAllParticipantPermissionsOff: () => void;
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
  isChatOpen,
  chatUnreadCount,
  audioInputDevices,
  videoInputDevices,
  selectedAudioDeviceId,
  selectedVideoDeviceId,
  isWaitingRoomEnabled,
  isMeetingLocked,
  participantPermissions,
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
  onToggleChat,
  onSendReaction,
  onSelectAudioInput,
  onSelectVideoInput,
  onFlipCamera,
  onOpenDeviceMenu,
  onChangeMeetingSetting,
  onTurnAllParticipantPermissionsOff,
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
    setOpenPopover((prev) => {
      const next = prev === kind ? null : kind;
      if (next === "audio" || next === "video") {
        onOpenDeviceMenu?.(next);
      }
      return next;
    });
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
            <div className={`${styles.popover} ${styles.devicePopover}`} role="menu" aria-label="Microphone selection">
              <div className={styles.popoverHeader}>Select a Microphone</div>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={!selectedAudioDeviceId}
                className={styles.popoverItem}
                onClick={() => {
                  onSelectAudioInput("");
                  setOpenPopover(null);
                }}
              >
                <span className={styles.deviceCheckCol} aria-hidden="true">
                  {!selectedAudioDeviceId && <CheckIcon size={14} />}
                </span>
                <span className={styles.deviceLabel}>Default</span>
              </button>
              {audioInputDevices.map((device, index) => {
                const isSelected = selectedAudioDeviceId === device.deviceId;
                return (
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    className={styles.popoverItem}
                    key={device.deviceId || `audio-${index}`}
                    onClick={() => {
                      onSelectAudioInput(device.deviceId);
                      setOpenPopover(null);
                    }}
                  >
                    <span className={styles.deviceCheckCol} aria-hidden="true">
                      {isSelected && <CheckIcon size={14} />}
                    </span>
                    <span className={styles.deviceLabel}>
                      {device.label || `Microphone ${index + 1}`}
                    </span>
                  </button>
                );
              })}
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
            <div className={`${styles.popover} ${styles.devicePopover}`} role="menu" aria-label="Camera selection">
              <div className={styles.popoverHeader}>Select a Camera</div>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={!selectedVideoDeviceId}
                className={styles.popoverItem}
                onClick={() => {
                  onSelectVideoInput("");
                  setOpenPopover(null);
                }}
              >
                <span className={styles.deviceCheckCol} aria-hidden="true">
                  {!selectedVideoDeviceId && <CheckIcon size={14} />}
                </span>
                <span className={styles.deviceLabel}>Default</span>
              </button>
              {videoInputDevices.map((device, index) => {
                const isSelected = selectedVideoDeviceId === device.deviceId;
                return (
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    className={styles.popoverItem}
                    key={device.deviceId || `video-${index}`}
                    onClick={() => {
                      onSelectVideoInput(device.deviceId);
                      setOpenPopover(null);
                    }}
                  >
                    <span className={styles.deviceCheckCol} aria-hidden="true">
                      {isSelected && <CheckIcon size={14} />}
                    </span>
                    <span className={styles.deviceLabel}>
                      {device.label || `Camera ${index + 1}`}
                    </span>
                  </button>
                );
              })}
              <div className={styles.deviceDivider} role="separator" />
              {onFlipCamera && (
                <button
                  type="button"
                  role="menuitem"
                  className={styles.popoverItem}
                  onClick={() => {
                    onFlipCamera();
                    setOpenPopover(null);
                  }}
                >
                  <span className={styles.deviceCheckCol} aria-hidden="true" />
                  <span className={styles.deviceLabel}>Flip Front / Back Camera</span>
                </button>
              )}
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
                <span className={styles.deviceCheckCol} aria-hidden="true">
                  {hideSelfView && <CheckIcon size={14} />}
                </span>
                <span className={styles.deviceLabel}>Hide Self View</span>
              </button>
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

        <button
          type="button"
          className={`${styles.chatBtn} ${isChatOpen ? styles.chatBtnActive : ""}`}
          onClick={onToggleChat}
          disabled={disabled}
          aria-label={isChatOpen ? "Close meeting chat" : "Open meeting chat"}
          aria-pressed={isChatOpen}
        >
          <span className={styles.chatIconWrap}>
            <ChatIcon size={20} />
            {chatUnreadCount > 0 && !isChatOpen && (
              <span className={styles.chatUnreadBadge} aria-label={`${chatUnreadCount} unread messages`}>
                {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
              </span>
            )}
          </span>
          <span className={styles.ctrlLabel}>Chat</span>
        </button>

        <div className={styles.reactionWrap}>
          <button
            type="button"
            className={`${styles.reactBtn} ${openPopover === "reaction" ? styles.reactBtnActive : ""}`}
            onClick={() => togglePopover("reaction")}
            disabled={disabled}
            aria-label="Open reactions"
            aria-haspopup="dialog"
            aria-expanded={openPopover === "reaction"}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8.2-4.8-9.8-10C.4 5.5 6.7 2.3 12 7.2c5.3-4.9 11.6-1.7 9.8 3.8C20.2 16.2 12 21 12 21Z" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
            <span className={styles.ctrlLabel}>React</span>
          </button>
          {openPopover === "reaction" && (
            <div className={styles.reactionPicker} role="dialog" aria-label="Meeting reactions">
              <div className={styles.reactionRow} aria-label="Reactions">
                {PRIMARY_REACTIONS.map(([emoji, label]) => (
                  <button type="button" key={emoji} onClick={() => { onSendReaction(emoji); setOpenPopover(null); }} aria-label={label} title={label}>{emoji}</button>
                ))}
              </div>
              <div className={styles.quickReactionRow} aria-label="Quick reactions">
                {QUICK_REACTIONS.map(([emoji, label]) => (
                  <button type="button" key={emoji} onClick={() => { onSendReaction(emoji); setOpenPopover(null); }} aria-label={label} title={label}>{emoji}</button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div
          className={`${styles.splitControl} ${styles.shareControl} ${isScreenSharing ? styles.splitControlSharing : ""}`}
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
          </div>
        )}

        {isHost && openPopover === "host" && (
          <div className={styles.hostPopover} role="dialog" aria-label="Host tools">
            <div className={styles.hostPopoverHeader}>
              <strong>Host tools</strong>
              <button type="button" onClick={() => setOpenPopover(null)} aria-label="Close host tools"><CloseIcon size={17} /></button>
            </div>
            <div className={styles.hostSectionTitle}>Meeting controls</div>
            <button type="button" className={styles.hostSettingRow} role="switch" aria-checked={isWaitingRoomEnabled} onClick={() => onChangeMeetingSetting("set_waiting_room", !isWaitingRoomEnabled)}>
              <span>Waiting room</span><span className={`${styles.switchTrack} ${isWaitingRoomEnabled ? styles.switchOn : ""}`} aria-hidden="true"><span /></span>
            </button>
            <button type="button" className={styles.hostSettingRow} role="switch" aria-checked={isMeetingLocked} onClick={() => onChangeMeetingSetting("set_meeting_lock", !isMeetingLocked)}>
              <span>Lock meeting</span><span className={`${styles.switchTrack} ${isMeetingLocked ? styles.switchOn : ""}`} aria-hidden="true"><span /></span>
            </button>
            <div className={styles.hostSectionDivider} />
            <div className={styles.permissionsHeading}>
              <span className={styles.hostSectionTitle}>Participant permissions</span>
              <button type="button" className={styles.turnAllOff} onClick={onTurnAllParticipantPermissionsOff}>Turn all off</button>
            </div>
            {([
              ["unmute_self", "Unmute self"],
              ["start_video", "Start video"],
              ["chat", "Chat"],
              ["rename_self", "Rename self"],
            ] as const).map(([key, label]) => (
              <button type="button" className={styles.permissionRow} role="switch" aria-checked={participantPermissions[key]} key={key} onClick={() => onChangeMeetingSetting("set_participant_permission", !participantPermissions[key], key)}>
                <span className={styles.permissionIcon} aria-hidden="true">{key === "unmute_self" ? "♩" : key === "start_video" ? "▣" : key === "chat" ? "▱" : "♙"}</span>
                <span className={styles.permissionLabel}>{label}</span>
                <span className={`${styles.switchTrack} ${participantPermissions[key] ? styles.switchOn : ""}`} aria-hidden="true"><span /></span>
              </button>
            ))}
            <div className={styles.hostSectionDivider} />
            <button type="button" className={styles.hostAction} onClick={onMuteAll}>Mute all participants</button>
            <button type="button" className={styles.hostAction} onClick={onToggleParticipants}>{isParticipantsOpen ? "Hide participants" : "Manage participants"}</button>
            <button type="button" className={styles.hostEndAction} onClick={onEndMeetingForAll}>End meeting for all</button>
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
                className={`${styles.popoverItem} ${styles.moreChatItem}`}
                onClick={() => {
                  onToggleChat();
                  setOpenPopover(null);
                }}
              >
                <span className={styles.moreMenuItemLeft}>
                  <ChatIcon size={14} />
                  <span>{isChatOpen ? "Close Chat" : "Chat"}</span>
                </span>
                {chatUnreadCount > 0 && !isChatOpen && (
                  <span className={styles.moreMenuBadge}>
                    {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                role="menuitem"
                className={`${styles.popoverItem} ${styles.moreShareItem}`}
                onClick={() => {
                  onToggleScreenShare();
                  setOpenPopover(null);
                }}
              >
                <span className={styles.moreMenuItemLeft}>
                  <ShareScreenIcon size={14} />
                  <span>{isScreenSharing ? "Stop Share" : "Share Screen"}</span>
                </span>
              </button>

              <div className={styles.moreReactSection} aria-label="Reactions">
                <div className={styles.moreSectionLabel}>Reactions</div>
                <div className={styles.moreReactionGrid}>
                  {[...PRIMARY_REACTIONS, ...QUICK_REACTIONS].map(([emoji, label]) => (
                    <button
                      type="button"
                      key={emoji}
                      className={styles.moreReactionBtn}
                      onClick={() => {
                        onSendReaction(emoji);
                        setOpenPopover(null);
                      }}
                      aria-label={label}
                      title={label}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              {isHost && (
                <div className={styles.moreHostSection}>
                  <div className={styles.moreSectionLabel}>Host tools</div>
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.popoverItem}
                    onClick={() => setOpenPopover("host")}
                  >
                    <span className={styles.moreMenuItemLeft}>
                      <HostToolsIcon size={14} />
                      <span>Host Controls &amp; Permissions</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.popoverItem}
                    onClick={() => {
                      onMuteAll();
                      setOpenPopover(null);
                    }}
                  >
                    <span className={styles.moreMenuItemLeft}>
                      <MicOffIcon size={14} />
                      <span>Mute All Participants</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={`${styles.popoverItem} ${styles.moreMenuDanger}`}
                    onClick={() => {
                      onEndMeetingForAll();
                      setOpenPopover(null);
                    }}
                  >
                    <span className={styles.moreMenuItemLeft}>
                      <span>End Meeting for All</span>
                    </span>
                  </button>
                </div>
              )}

              <div className={`${styles.moreDivider} ${styles.moreCollapsedDivider}`} />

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
