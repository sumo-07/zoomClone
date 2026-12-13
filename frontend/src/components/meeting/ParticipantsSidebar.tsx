"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CloseIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  MicOffIcon,
  MicOnIcon,
  MoreDotsIcon,
  PopOutIcon,
  VideoOffIcon,
  VideoOnIcon,
} from "@/components/Icons";
import { copyInviteLink, getInitials } from "@/lib/meeting";
import type { Participant } from "@/types/meeting";
import styles from "./ParticipantsSidebar.module.css";

interface ParticipantsSidebarProps {
  meetingCode: string;
  participants: Participant[];
  waitingParticipants: Participant[];
  localParticipantId: string;
  pinnedParticipantIds: string[];
  isLocalHost: boolean;
  canUnmuteSelf: boolean;
  canStartVideo: boolean;
  canRenameSelf: boolean;
  onClose: () => void;
  onToggleParticipantMic: (participantId: string) => void;
  onToggleParticipantCamera: (participantId: string) => void;
  onAskStartVideo: (participantId: string) => void;
  onRemoveParticipant: (participantId: string) => void;
  onMoveToWaitingRoom: (participantId: string) => void;
  onMakeHost: (participantId: string) => void;
  onRenameParticipant: (participantId: string, name: string) => void;
  onToggleMultiPin: (participantId: string) => void;
  onTogglePin: (participantId: string) => void;
  onOpenPrivateChat: (participantId: string) => void;
  onMuteAll: () => void;
  onAdmitParticipant: (participantId: string) => void;
  onDenyParticipant: (participantId: string) => void;
  onToggleSelfMic: () => void;
  onToggleSelfCamera: () => void;
}

function getParticipantSuffix(isSelf: boolean, isHost: boolean): string {
  if (isSelf && isHost) return " (Host, me)";
  if (isSelf) return " (me)";
  if (isHost) return " (Host)";
  return " (Guest)";
}

export function ParticipantsSidebar({
  meetingCode,
  participants,
  waitingParticipants,
  localParticipantId,
  pinnedParticipantIds,
  isLocalHost,
  canUnmuteSelf,
  canStartVideo,
  canRenameSelf,
  onClose,
  onToggleParticipantMic,
  onToggleParticipantCamera,
  onAskStartVideo,
  onRemoveParticipant,
  onMoveToWaitingRoom,
  onMakeHost,
  onRenameParticipant,
  onToggleMultiPin,
  onTogglePin,
  onOpenPrivateChat,
  onMuteAll,
  onAdmitParticipant,
  onDenyParticipant,
  onToggleSelfMic,
  onToggleSelfCamera,
}: ParticipantsSidebarProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const [isWaitingExpanded, setIsWaitingExpanded] = useState(true);
  const [isJoinedExpanded, setIsJoinedExpanded] = useState(true);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isPoppedOut, setIsPoppedOut] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const dragStart = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const offset = useRef({ x: 0, y: 0 });
  const animation = useRef<Animation | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);

  useEffect(() => {
    if (!renamingId) return;
    requestAnimationFrame(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    });
  }, [renamingId]);

  const startRename = (participant: Participant) => {
    setOpenMenuId(null);
    setRenamingId(participant.id);
    setRenameValue(participant.name);
  };

  const submitRename = () => {
    if (!renamingId) return;
    const nextName = renameValue.trim();
    if (nextName) {
      onRenameParticipant(renamingId, nextName);
    }
    setRenamingId(null);
  };

  const cancelRename = () => {
    setRenamingId(null);
  };

  useEffect(() => {
    if (!isPoppedOut) return;

    const keepPanelInBounds = () => {
      const panelElement = panelRef.current;
      if (!panelElement) return;

      const rect = panelElement.getBoundingClientRect();
      const baseLeft = rect.left - offset.current.x;
      const baseTop = rect.top - offset.current.y;
      const x = Math.max(
        -baseLeft - rect.width / 2,
        Math.min(innerWidth - baseLeft - rect.width / 2, offset.current.x)
      );
      const y = Math.max(
        -baseTop - rect.height / 2,
        Math.min(innerHeight - baseTop - rect.height / 2, offset.current.y)
      );

      if (x === offset.current.x && y === offset.current.y) return;
      offset.current = { x, y };
      if (!animation.current) {
        animation.current = panelElement.animate(
          [{ transform: "translate(0, 0)" }],
          { duration: 0, fill: "forwards" }
        );
      }
      (animation.current.effect as KeyframeEffect | null)?.setKeyframes([
        { transform: `translate(${x}px, ${y}px)` },
      ]);
    };

    keepPanelInBounds();
    window.addEventListener("resize", keepPanelInBounds);
    return () => window.removeEventListener("resize", keepPanelInBounds);
  }, [isPoppedOut]);

  const handleInvite = async () => {
    const ok = await copyInviteLink(meetingCode);
    if (ok) {
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 2000);
    }
  };

  const handleDragStart = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isPoppedOut || (event.target as HTMLElement).closest("button")) return;
    dragStart.current = { x: event.clientX, y: event.clientY, dx: offset.current.x, dy: offset.current.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleDragMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    const panel = panelRef.current;
    if (!start || !panel) return;
    const rect = panel.getBoundingClientRect();
    const left = rect.left - offset.current.x;
    const top = rect.top - offset.current.y;
    const x = Math.max(-left - rect.width / 2, Math.min(innerWidth - left - rect.width / 2, start.dx + event.clientX - start.x));
    const y = Math.max(-top - rect.height / 2, Math.min(innerHeight - top - rect.height / 2, start.dy + event.clientY - start.y));
    offset.current = { x, y };
    if (!animation.current) {
      animation.current = panel.animate([{ transform: "translate(0, 0)" }], { duration: 0, fill: "forwards" });
    }
    (animation.current.effect as KeyframeEffect | null)?.setKeyframes([{ transform: `translate(${x}px, ${y}px)` }]);
  };

  const handleDragEnd = () => {
    dragStart.current = null;
  };

  const panel = (
    <aside ref={panelRef} className={`${styles.sidebar} ${isPoppedOut ? styles.sidebarPoppedOut : ""}`} aria-label="Participants">
      <div
        className={`${styles.header} ${isPoppedOut ? styles.draggableHeader : ""}`}
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
      >
        <h2 className={styles.title}>Participants ({participants.length + waitingParticipants.length})</h2>
        <div className={styles.headerActions}>
          <button type="button" className={styles.closeBtn} onClick={() => {
            if (isPoppedOut) {
              animation.current?.cancel();
              animation.current = null;
              offset.current = { x: 0, y: 0 };
            }
            setIsPoppedOut((poppedOut) => !poppedOut);
          }} aria-label={isPoppedOut ? "Dock participants" : "Pop out participants"} title={isPoppedOut ? "Dock" : "Pop Out"}>
            <PopOutIcon size={17} />
          </button>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close participants">
            <CloseIcon size={16} />
          </button>
        </div>
      </div>

      <div className={styles.list}>
        {isLocalHost && waitingParticipants.length > 0 && (
          <section className={styles.waitingSection} aria-label="Waiting room">
            <div className={styles.waitingHeader}>
              <button
                type="button"
                className={styles.waitingTitle}
                onClick={() => setIsWaitingExpanded((expanded) => !expanded)}
                aria-expanded={isWaitingExpanded}
              >
                {isWaitingExpanded ? <ChevronDownIcon size={13} /> : <ChevronRightIcon size={13} />}
                Waiting Room ({waitingParticipants.length})
              </button>
              <button type="button" className={styles.messageButton} disabled title="Meeting chat isn’t available yet">Message</button>
            </div>
            {isWaitingExpanded && waitingParticipants.map((p) => {
              const waitingMenuOpen = openMenuId === `waiting:${p.id}`;
              return (
                <div key={p.id} className={styles.waitingRow}>
                  <div className={styles.userInfo}>
                    <span className={`${styles.avatar} ${styles.waitingAvatar}`}>{getInitials(p.name)}</span>
                    <span className={styles.name}>{p.name}<span className={styles.nameSuffix}>(Guest)</span></span>
                  </div>
                  <div className={styles.waitingActions}>
                    <div className={styles.moreWrap}>
                      <button type="button" className={styles.moreBtn} aria-label={`More options for ${p.name}`} onClick={() => setOpenMenuId(waitingMenuOpen ? null : `waiting:${p.id}`)}>
                        <MoreDotsIcon size={15} />
                      </button>
                      {waitingMenuOpen && (
                        <div className={styles.menu} role="menu">
                          <button type="button" role="menuitem" className={`${styles.menuItem} ${styles.menuItemDanger}`} onClick={() => {
                            setOpenMenuId(null);
                            onDenyParticipant(p.id);
                          }}>Remove</button>
                        </div>
                      )}
                    </div>
                    <button type="button" className={styles.admitBtn} onClick={() => onAdmitParticipant(p.id)}>Admit</button>
                  </div>
                </div>
              );
            })}
          </section>
        )}
        <section className={styles.joinedSection} aria-label="Joined participants">
          <button
            type="button"
            className={styles.joinedTitle}
            onClick={() => setIsJoinedExpanded((expanded) => !expanded)}
            aria-expanded={isJoinedExpanded}
          >
            {isJoinedExpanded ? <ChevronDownIcon size={13} /> : <ChevronRightIcon size={13} />}
            Joined ({participants.length})
          </button>
          {isJoinedExpanded && participants.map((p, idx) => {
          const key = p.id || `participant-${idx}`;
          const isSelf = p.id === localParticipantId;
          const showHostActions = isLocalHost && !isSelf;
          const showMenu = !isSelf;
          const showSelfActions = isSelf;
          const menuOpen = openMenuId === p.id;

          const suffix = getParticipantSuffix(isSelf, p.is_host);
          const isRenaming = renamingId === p.id;

          return (
            <div key={key} className={styles.row}>
              <div className={styles.userInfo}>
                <span className={styles.avatar}>{getInitials(p.name)}</span>
                {isRenaming ? (
                  <form
                    className={styles.renameForm}
                    onSubmit={(event) => {
                      event.preventDefault();
                      submitRename();
                    }}
                  >
                    <input
                      ref={renameInputRef}
                      type="text"
                      className={styles.renameInput}
                      value={renameValue}
                      onChange={(event) => setRenameValue(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          event.preventDefault();
                          cancelRename();
                        }
                      }}
                      aria-label={`Rename ${p.name}`}
                    />
                    <button type="submit" className={styles.renameSaveBtn}>
                      Save
                    </button>
                    <button
                      type="button"
                      className={styles.renameCancelBtn}
                      onClick={cancelRename}
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <span className={styles.name}>
                    {p.name}
                    <span className={styles.nameSuffix}>{suffix}</span>
                  </span>
                )}
              </div>

              {!isRenaming && (
                <div className={styles.rowRight}>
                {showSelfActions || showHostActions ? (
                  <>
                    <button type="button" className={`${styles.statusIcon} ${p.is_muted ? styles.statusMuted : ""}`} onClick={isSelf ? onToggleSelfMic : () => onToggleParticipantMic(p.id)} aria-label={p.is_muted ? `Unmute ${isSelf ? "your microphone" : p.name}` : `Mute ${isSelf ? "your microphone" : p.name}`} title={p.is_muted ? "Unmute microphone" : "Mute microphone"} aria-pressed={p.is_muted}>
                      {p.is_muted ? <MicOffIcon size={15} /> : <MicOnIcon size={15} />}
                    </button>
                    <button type="button" className={`${styles.statusIcon} ${p.is_camera_off ? styles.statusMuted : ""}`} onClick={isSelf ? onToggleSelfCamera : () => onToggleParticipantCamera(p.id)} aria-label={p.is_camera_off ? `Turn on ${isSelf ? "your camera" : `${p.name}'s camera`}` : `Turn off ${isSelf ? "your camera" : `${p.name}'s camera`}`} title={p.is_camera_off ? "Turn camera on" : "Turn camera off"} aria-pressed={p.is_camera_off}>
                      {p.is_camera_off ? <VideoOffIcon size={15} /> : <VideoOnIcon size={15} />}
                    </button>
                  </>
                ) : (
                  <>
                    <span className={`${styles.statusIcon} ${p.is_muted ? styles.statusMuted : ""}`} title={p.is_muted ? "Muted" : "Unmuted"}>
                      {p.is_muted ? <MicOffIcon size={15} /> : <MicOnIcon size={15} />}
                    </span>
                    <span className={`${styles.statusIcon} ${p.is_camera_off ? styles.statusMuted : ""}`} title={p.is_camera_off ? "Camera Off" : "Camera On"}>
                      {p.is_camera_off ? <VideoOffIcon size={15} /> : <VideoOnIcon size={15} />}
                    </span>
                  </>
                )}

                {showSelfActions && (
                  <div className={styles.moreWrap}>
                    <button type="button" className={styles.moreBtn} aria-label="More options for you" onClick={() => setOpenMenuId(menuOpen ? null : p.id)}>
                      <MoreDotsIcon size={15} />
                    </button>
                    {menuOpen && (
                      <div className={styles.menu} role="menu">
                        <button type="button" role="menuitem" className={styles.menuItem} onClick={() => {
                          setOpenMenuId(null);
                          onToggleSelfMic();
                        }} disabled={p.is_muted && !isLocalHost && !canUnmuteSelf}>{p.is_muted ? "Unmute" : "Mute"}</button>
                        <button type="button" role="menuitem" className={styles.menuItem} onClick={() => {
                          setOpenMenuId(null);
                          onToggleSelfCamera();
                        }} disabled={p.is_camera_off && !isLocalHost && !canStartVideo}>{p.is_camera_off ? "Start Video" : "Stop Video"}</button>
                        {(isLocalHost || canRenameSelf) && <button type="button" role="menuitem" className={styles.menuItem} onClick={() => startRename(p)}>Rename self</button>}
                      </div>
                    )}
                  </div>
                )}

                {showMenu && (
                  <div className={styles.moreWrap}>
                    <button
                      type="button"
                      className={styles.moreBtn}
                      aria-label={`More options for ${p.name}`}
                      onClick={() => setOpenMenuId(menuOpen ? null : p.id)}
                    >
                      <MoreDotsIcon size={15} />
                    </button>

                    {menuOpen && (
                      <div className={styles.menu} role="menu">
                        <button type="button" role="menuitem" className={styles.menuItem} onClick={() => {
                          setOpenMenuId(null);
                          onOpenPrivateChat(p.id);
                        }}>Chat</button>
                        {isLocalHost && p.is_camera_off && <button type="button" role="menuitem" className={styles.menuItem} onClick={() => {
                          setOpenMenuId(null);
                          onAskStartVideo(p.id);
                        }}>Ask For Start Video</button>}
                        <div className={styles.menuDivider} />
                        <button type="button" role="menuitem" className={styles.menuItem} onClick={() => {
                          setOpenMenuId(null);
                          onTogglePin(p.id);
                        }}>{pinnedParticipantIds.includes(p.id) ? "Remove Pin" : "Add Pin"}</button>
                        {isLocalHost && <button type="button" role="menuitem" className={styles.menuItem} onClick={() => {
                          setOpenMenuId(null);
                          onMakeHost(p.id);
                        }}>Make Host</button>}
                        {isLocalHost && <button type="button" role="menuitem" className={styles.menuItem} onClick={() => startRename(p)}>Rename</button>}
                        {isLocalHost && <>
                          <div className={styles.menuDivider} />
                          <button type="button" role="menuitem" className={styles.menuItem} onClick={() => {
                            setOpenMenuId(null);
                            onToggleMultiPin(p.id);
                          }}>{p.allow_multi_pin ? "Disallow Multi-pin" : "Allow to Multi-pin"}</button>
                          <div className={styles.menuDivider} />
                          <button type="button" role="menuitem" className={styles.menuItem} onClick={() => {
                            setOpenMenuId(null);
                            onMoveToWaitingRoom(p.id);
                          }}>Put in Waiting Room</button>
                        </>}
                        {isLocalHost && <button
                          type="button"
                          role="menuitem"
                          className={`${styles.menuItem} ${styles.menuItemDanger}`}
                          onClick={() => {
                            setOpenMenuId(null);
                            onRemoveParticipant(p.id);
                          }}
                        >
                          Remove
                        </button>}
                      </div>
                    )}
                  </div>
                )}
              </div>
              )}
            </div>
          );
          })}
        </section>
      </div>

      <div className={styles.footer}>
        <button type="button" className={styles.footerPillBtn} onClick={handleInvite}>
          {inviteCopied ? "Copied!" : "Invite"}
        </button>
        {isLocalHost && (
          <button type="button" className={styles.footerPillBtn} onClick={onMuteAll}>
            Mute All
          </button>
        )}
        {isLocalHost && (
          <div className={styles.moreWrap}>
            <button type="button" className={styles.footerPillBtn} onClick={() => setIsMoreOpen((open) => !open)} aria-expanded={isMoreOpen}>
              More
            </button>
            {isMoreOpen && (
              <div className={`${styles.menu} ${styles.footerMenu}`} role="menu">
                <button type="button" role="menuitem" className={styles.menuItem} onClick={() => {
                  setIsMoreOpen(false);
                  void handleInvite();
                }}>{inviteCopied ? "Invite copied" : "Copy invite link"}</button>
                <button type="button" role="menuitem" className={styles.menuItem} onClick={() => {
                  setIsMoreOpen(false);
                  onMuteAll();
                }}>Mute All</button>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
  return isPoppedOut && typeof document !== "undefined"
    ? createPortal(panel, document.body)
    : panel;
}
