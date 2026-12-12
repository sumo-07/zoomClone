"use client";

import React, { useState } from "react";
import { CheckIcon, CopyIcon } from "@/components/Icons";
import {
  copyInviteLink,
  formatDuration,
  formatMeetingCode,
  formatMeetingTime,
} from "@/lib/meeting";
import type { Meeting } from "@/types/meeting";
import styles from "./MeetingList.module.css";

interface MeetingListProps {
  title: string;
  meetings: Meeting[];
  emptyMessage: string;
  onJoinOrStart: (code: string) => void;
  actionLabel?: "Start" | "Join";
}

export function MeetingList({
  title,
  meetings,
  emptyMessage,
  onJoinOrStart,
  actionLabel = "Start",
}: MeetingListProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCopy = async (code: string) => {
    const ok = await copyInviteLink(code);
    if (ok) {
      setCopiedCode(code);
      setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 2000);
    }
  };

  return (
    <section className={styles.section}>
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle}>{title}</h2>
        <span className={styles.count}>{meetings.length}</span>
      </div>

      {meetings.length === 0 ? (
        <div className={styles.emptyCard}>{emptyMessage}</div>
      ) : (
        <div className={styles.list}>
          {meetings.map((meeting) => {
            const isCopied = copiedCode === meeting.code;
            const isActive = meeting.status === "active";
            const isEnded = meeting.status === "ended";

            return (
              <article key={meeting.id || meeting.code} className={styles.card}>
                <div className={styles.info}>
                  <div className={styles.titleRow}>
                    <span className={styles.title}>{meeting.title}</span>
                    {isActive && <span className="badge badgeGreen">Live</span>}
                    {meeting.status === "scheduled" && (
                      <span className="badge badgeBlue">Scheduled</span>
                    )}
                    {isEnded && <span className="badge badgeGray">Ended</span>}
                  </div>
                  <div className={styles.metaRow}>
                    <span>{formatMeetingTime(meeting.scheduled_at ?? meeting.created_at)}</span>
                    <span>&middot;</span>
                    <span>{formatDuration(meeting.duration_minutes)}</span>
                    <span>&middot;</span>
                    <span>
                      ID: <span className={styles.meetingId}>{formatMeetingCode(meeting.code)}</span>
                    </span>
                  </div>
                </div>

                <div className={styles.cardActions}>
                  <button
                    type="button"
                    className="btn btnSecondary"
                    onClick={() => handleCopy(meeting.code)}
                    title="Copy Invite Link"
                  >
                    {isCopied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
                    <span>{isCopied ? "Copied!" : "Copy Invite"}</span>
                  </button>
                  {!isEnded && (
                    <button
                      type="button"
                      className="btn btnPrimary"
                      onClick={() => onJoinOrStart(meeting.code)}
                    >
                      {isActive ? "Join" : actionLabel}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
