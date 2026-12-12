"use client";

import React, { useState } from "react";
import {
  CloseIcon,
  MicOffIcon,
  MicOnIcon,
  MoreDotsIcon,
  VideoOffIcon,
  VideoOnIcon,
} from "@/components/Icons";
import { getInitials } from "@/lib/meeting";
import type { Participant } from "@/types/meeting";
import styles from "./ParticipantsSidebar.module.css";

interface ParticipantsSidebarProps {
  participants: Participant[];
  localParticipantId: string;
  isLocalHost: boolean;
  onClose: () => void;
  onMuteParticipant: (participantId: string) => void;
  onAskUnmute: (participantId: string) => void;
  onRemoveParticipant: (participantId: string) => void;
  onMuteAll: () => void;
}

export function ParticipantsSidebar({
  participants,
  localParticipantId,
  isLocalHost,
  onClose,
  onMuteParticipant,
  onAskUnmute,
  onRemoveParticipant,
  onMuteAll,
}: ParticipantsSidebarProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  return (
    <aside className={styles.sidebar} aria-label="Participants">
      <div className={styles.header}>
        <h2 className={styles.title}>Participants ({participants.length})</h2>
        <button
          type="button"
          className={styles.closeBtn}
          onClick={onClose}
          aria-label="Close participants"
        >
          <CloseIcon size={16} />
        </button>
      </div>

      <div className={styles.list}>
        {participants.map((p, idx) => {
          const key = p.id || `participant-${idx}`;
          const isSelf = p.id === localParticipantId;
          const showHostActions = isLocalHost && !isSelf;
          const menuOpen = openMenuId === p.id;

          return (
            <div key={key} className={styles.row}>
              <div className={styles.userInfo}>
                <span className={styles.avatar}>{getInitials(p.name)}</span>
                <div className={styles.nameBlock}>
                  <span className={styles.name}>
                    {p.name}
                    {isSelf ? " (Me)" : ""}
                  </span>
                  {p.is_host && <span className={styles.roleSub}>Host</span>}
                </div>
              </div>

              <div className={styles.rowRight}>
                {showHostActions && (
                  <button
                    type="button"
                    className={styles.quickMuteBtn}
                    onClick={() =>
                      p.is_muted ? onAskUnmute(p.id) : onMuteParticipant(p.id)
                    }
                  >
                    {p.is_muted ? "Ask to Unmute" : "Mute"}
                  </button>
                )}

                <span
                  className={`${styles.statusIcon} ${p.is_muted ? styles.statusMuted : ""}`}
                  title={p.is_muted ? "Muted" : "Unmuted"}
                >
                  {p.is_muted ? <MicOffIcon size={15} /> : <MicOnIcon size={15} />}
                </span>

                <span
                  className={`${styles.statusIcon} ${p.is_camera_off ? styles.statusMuted : ""}`}
                  title={p.is_camera_off ? "Camera Off" : "Camera On"}
                >
                  {p.is_camera_off ? <VideoOffIcon size={15} /> : <VideoOnIcon size={15} />}
                </span>

                {showHostActions && (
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
                        <button
                          type="button"
                          role="menuitem"
                          className={styles.menuItem}
                          onClick={() => {
                            setOpenMenuId(null);
                            if (p.is_muted) {
                              onAskUnmute(p.id);
                            } else {
                              onMuteParticipant(p.id);
                            }
                          }}
                        >
                          {p.is_muted ? "Ask to Unmute" : "Mute"}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className={`${styles.menuItem} ${styles.menuItemDanger}`}
                          onClick={() => {
                            setOpenMenuId(null);
                            onRemoveParticipant(p.id);
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {isLocalHost && (
        <div className={styles.footer}>
          <button type="button" className={styles.muteAllBtn} onClick={onMuteAll}>
            Mute All
          </button>
        </div>
      )}
    </aside>
  );
}
