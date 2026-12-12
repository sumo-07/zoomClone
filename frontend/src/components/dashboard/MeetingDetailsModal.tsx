"use client";

import { useEffect, useState } from "react";
import {
  CheckIcon,
  ClockIcon,
  CloseIcon,
  CopyIcon,
  DescriptionLinesIcon,
  LinkPinIcon,
  ParticipantsIcon,
  TrashIcon,
  VideoOnIcon,
} from "@/components/Icons";
import { buildInviteLink, copyInviteLink, formatMeetingCode, getInitials, getMeetingDate } from "@/lib/meeting";
import type { Meeting } from "@/types/meeting";
import styles from "./MeetingDetailsModal.module.css";

interface MeetingDetailsModalProps {
  meeting: Meeting;
  onClose: () => void;
  onStart: (code: string) => void;
  onDelete: (meeting: Meeting) => Promise<void>;
}

function formatDateTime(meeting: Meeting): string {
  const start = getMeetingDate(meeting);
  if (!start) return "Instant meeting";
  const end = new Date(start.getTime() + (meeting.duration_minutes || 30) * 60_000);
  const date = start.toLocaleDateString([], {
    weekday: "long", month: "long", day: "numeric",
  });
  const startTime = start.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const endTime = end.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return `${date}, ${startTime} - ${endTime}`;
}

export function MeetingDetailsModal({ meeting, onClose, onStart, onDelete }: MeetingDetailsModalProps) {
  const [copied, setCopied] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showJoinInfo, setShowJoinInfo] = useState(false);
  const invitees = meeting.invitees?.split(/[,;\n]/).map((name) => name.trim()).filter(Boolean) ?? [];

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const copyLink = async () => {
    setCopied(await copyInviteLink(meeting.code));
  };

  const deleteMeeting = async () => {
    setIsDeleting(true);
    setError(null);
    try {
      await onDelete(meeting);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to remove this meeting.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className={styles.backdrop} role="presentation" onClick={onClose}>
      <aside
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="meeting-details-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.topBar}>
          <button type="button" className={styles.iconButton} onClick={deleteMeeting} disabled={isDeleting} aria-label="Remove meeting" title="Remove meeting">
            {isDeleting ? <span className={styles.spinner} /> : <TrashIcon size={17} />}
          </button>
          <button type="button" className={styles.iconButton} onClick={onClose} aria-label="Close meeting details">
            <CloseIcon size={18} />
          </button>
        </div>

        <div className={styles.body}>
          <h2 id="meeting-details-title" className={styles.title}>{meeting.title}</h2>
          <div className={styles.row}>
            <ClockIcon size={18} className={styles.mutedIcon} />
            <span>{formatDateTime(meeting)}</span>
          </div>

          <div className={styles.row}>
            <VideoOnIcon size={18} className={styles.mutedIcon} />
            <div className={styles.actionColumn}>
              <button type="button" className={styles.startButton} onClick={() => onStart(meeting.code)}>
                <VideoOnIcon size={16} /> Start
              </button>
              <button type="button" className={styles.textButton} onClick={() => setShowJoinInfo((visible) => !visible)}>
                {showJoinInfo ? "Hide join info" : "View join info"}
              </button>
              {showJoinInfo && <span className={styles.joinInfo}>Meeting ID: {formatMeetingCode(meeting.code)}{meeting.requires_passcode ? " · A passcode is required" : ""}</span>}
              {error && <p className={styles.error}>{error}</p>}
            </div>
          </div>

          <div className={styles.divider} />
          <div className={styles.row}>
            <LinkPinIcon size={18} className={styles.mutedIcon} />
            <button type="button" className={styles.linkButton} onClick={copyLink} title={buildInviteLink(meeting.code)}>
              <span>{copied ? "Copied invite link" : buildInviteLink(meeting.code)}</span>
              {copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
            </button>
          </div>

          <div className={styles.divider} />
          <section className={styles.invitees}>
            <div className={styles.row}>
              <ParticipantsIcon size={18} className={styles.mutedIcon} />
              <span className={styles.sectionLabel}>Invitees</span>
            </div>
            <div className={styles.person}>
              <span className={styles.avatar}>{getInitials(meeting.host_name || "Alex Morgan")}</span>
              <span>{meeting.host_name?.trim() || "Alex Morgan"} (Host)</span>
            </div>
            {invitees.map((invitee) => (
              <div className={styles.person} key={invitee}>
                <span className={`${styles.avatar} ${styles.guestAvatar}`}>{getInitials(invitee)}</span>
                <span>{invitee}</span>
              </div>
            ))}
          </section>

          <div className={styles.divider} />
          <div className={styles.row}>
            <DescriptionLinesIcon size={18} className={styles.mutedIcon} />
            <span className={styles.sectionLabel}>Description</span>
          </div>
          <p className={styles.description}>{meeting.description?.trim() || "No description added."}</p>
        </div>
      </aside>
    </div>
  );
}
