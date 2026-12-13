"use client";

import { useEffect, useState } from "react";
import {
  ChatIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  CopyIcon,
  DescriptionLinesIcon,
  EditPencilIcon,
  LinkPinIcon,
  MoreDotsIcon,
  NotesIcon,
  PaperclipIcon,
  ParticipantsIcon,
  TrashIcon,
  VideoOnIcon,
} from "@/components/Icons";
import { getMeetingPasscode } from "@/lib/api";
import { buildInviteLink, copyInviteLink, formatMeetingCode, getInitials, getMeetingDate, getStoredMeetingPasscode, isMeetingExpired, storeMeetingPasscode } from "@/lib/meeting";
import type { Meeting } from "@/types/meeting";
import styles from "./MeetingDetailsModal.module.css";

interface MeetingDetailsModalProps {
  meeting: Meeting;
  onClose: () => void;
  onStart: (code: string, occurrenceAt?: string | null) => void;
  onEdit: (meeting: Meeting) => void;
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

export function MeetingDetailsModal({ meeting, onClose, onStart, onEdit, onDelete }: MeetingDetailsModalProps) {
  const [copied, setCopied] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showJoinInfo, setShowJoinInfo] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [invitePasscode, setInvitePasscode] = useState(
    () => meeting.passcode ?? getStoredMeetingPasscode(meeting.code)
  );
  const [isLoadingPasscode, setIsLoadingPasscode] = useState(false);
  const [inviteesCopied, setInviteesCopied] = useState(false);
  const invitees = meeting.invitees?.split(/[,;\n]/).map((name) => name.trim()).filter(Boolean) ?? [];

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    const stored = meeting.passcode ?? getStoredMeetingPasscode(meeting.code);
    setInvitePasscode(stored);
    if (stored || !meeting.requires_passcode) return;

    setIsLoadingPasscode(true);
    void getMeetingPasscode(meeting.code)
      .then((passcode) => {
        if (cancelled) return;
        setInvitePasscode(passcode);
        storeMeetingPasscode(meeting.code, passcode);
      })
      .catch(() => {
        if (!cancelled) setInvitePasscode(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingPasscode(false);
      });
    return () => { cancelled = true; };
  }, [meeting.code, meeting.passcode, meeting.requires_passcode]);

  const isLive = meeting.status === "active";
  const isExpired = !isLive && (isMeetingExpired(meeting) || (meeting.status === "ended" && !meeting.can_restart));

  const copyLink = async () => {
    setCopied(await copyInviteLink(meeting.code, invitePasscode));
  };

  const invitationText = [
    (meeting.host_name?.trim() || "Alex Morgan") + " is inviting you to a scheduled Zoom meeting.",
    "",
    "Join Zoom Meeting",
    buildInviteLink(meeting.code, invitePasscode),
    "",
    "Meeting ID: " + formatMeetingCode(meeting.code),
    ...(meeting.requires_passcode ? ["Passcode: " + (invitePasscode ?? "")] : []),
  ].join("\n");

  const copyInvitees = async () => {
    const inviteeText = [meeting.host_name?.trim() || "Alex Morgan", ...invitees].join("\n");
    try {
      await navigator.clipboard.writeText(inviteeText);
      setInviteesCopied(true);
      window.setTimeout(() => setInviteesCopied(false), 1800);
    } catch {
      setError("Unable to copy invitees in this browser.");
    }
  };

  const copyInvitation = async () => {
    try {
      await navigator.clipboard.writeText(invitationText);
      setShowMoreMenu(false);
    } catch {
      setError("Unable to copy the invitation in this browser.");
    }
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
          <button type="button" className={styles.iconButton} onClick={() => onEdit(meeting)} disabled={meeting.status !== "scheduled"} aria-label="Edit meeting" title={meeting.status === "scheduled" ? "Edit meeting settings" : "Only scheduled meetings can be edited"}>
            <EditPencilIcon size={17} />
          </button>
          <button type="button" className={styles.iconButton} onClick={deleteMeeting} disabled={isDeleting} aria-label="Remove meeting" title="Remove meeting">
            {isDeleting ? <span className={styles.spinner} /> : <TrashIcon size={17} />}
          </button>
          <div className={styles.moreWrap}>
            <button type="button" className={styles.iconButton} onClick={() => setShowMoreMenu((open) => !open)} aria-label="More meeting options" aria-expanded={showMoreMenu}>
              <MoreDotsIcon size={18} />
            </button>
            {showMoreMenu && (
              <div className={styles.moreMenu} role="menu">
                <button type="button" role="menuitem" onClick={() => void copyInvitation()}>
                  <CopyIcon size={15} /> Copy invitation
                </button>
                <button type="button" role="menuitem" onClick={() => void deleteMeeting()} disabled={isDeleting}>
                  <TrashIcon size={15} /> Remove meeting
                </button>
              </div>
            )}
          </div>
          <span className={styles.topDivider} aria-hidden="true" />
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
              <button
                type="button"
                className={styles.startButton}
                disabled={isExpired}
                title={isExpired ? "This meeting has expired" : undefined}
                onClick={() => onStart(
                  meeting.code,
                  meeting.recurrence !== "never" ? meeting.scheduled_at : null
                )}
              >
                <VideoOnIcon size={16} /> {isExpired ? "Expired" : isLive ? "Join" : "Start"}
              </button>
              <button type="button" className={styles.chatButton} disabled title="Meeting chat isn’t available yet">
                <ChatIcon size={16} /> Chat
              </button>
              <button type="button" className={styles.textButton} onClick={() => setShowJoinInfo((visible) => !visible)}>
                {showJoinInfo ? "Hide join info" : "View join info"}
              </button>
              {showJoinInfo && (
                <span className={styles.joinInfo}>
                  Meeting ID: {formatMeetingCode(meeting.code)}
                  {meeting.requires_passcode && (
                    <span className={styles.passcodeInfoLine}>
                      Passcode: {invitePasscode ?? (isLoadingPasscode ? "Loading…" : "Unavailable in this host session")}
                    </span>
                  )}
                </span>
              )}
              {error && <p className={styles.error}>{error}</p>}
            </div>
          </div>

          <div className={styles.divider} />
          <div className={styles.row}>
            <LinkPinIcon size={18} className={styles.mutedIcon} />
            <button type="button" className={styles.linkButton} onClick={copyLink} title={buildInviteLink(meeting.code, invitePasscode)}>
              <span>{copied ? "Copied invite link" : buildInviteLink(meeting.code, invitePasscode)}</span>
              {copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
            </button>
          </div>

          <div className={styles.divider} />
          <section className={styles.invitees}>
            <div className={styles.inviteesHeader}>
              <div className={styles.row}>
                <ParticipantsIcon size={18} className={styles.mutedIcon} />
                <span className={styles.sectionLabel}>Invitees</span>
              </div>
              <button type="button" className={styles.iconButton} onClick={() => void copyInvitees()} aria-label="Copy invitees" title={inviteesCopied ? "Copied" : "Copy invitees"}>
                {inviteesCopied ? <CheckIcon size={17} /> : <CopyIcon size={17} />}
              </button>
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
          <button type="button" className={styles.detailAction} disabled title="Attachments aren’t available yet">
            <PaperclipIcon size={18} className={styles.mutedIcon} />
            <span>Add attachments</span>
          </button>

          <div className={styles.divider} />
          <button type="button" className={styles.detailAction} disabled title="Agenda editing isn’t available yet">
            <NotesIcon size={18} className={styles.mutedIcon} />
            <span>Create agenda</span>
          </button>

          <div className={styles.divider} />
          <div className={styles.row}>
            <DescriptionLinesIcon size={18} className={styles.mutedIcon} />
            <span className={styles.sectionLabel}>Description</span>
          </div>
          {meeting.description?.trim() && <p className={styles.description}>{meeting.description.trim()}</p>}
          <div className={styles.invitationBody}>
            <span className={styles.invitationRule} aria-hidden="true" />
            <p>{(meeting.host_name?.trim() || "Alex Morgan") + " is inviting you to a scheduled Zoom meeting."}</p>
            <strong>Join Zoom Meeting</strong>
            <a href={buildInviteLink(meeting.code, invitePasscode)}>{buildInviteLink(meeting.code, invitePasscode)}</a>
            <p>Meeting ID: {formatMeetingCode(meeting.code)}</p>
            {meeting.requires_passcode && <p>Passcode: {invitePasscode ?? (isLoadingPasscode ? "Loading…" : "Unavailable in this host session")}</p>}
            <span className={styles.invitationRule} aria-hidden="true" />
          </div>
        </div>
      </aside>
    </div>
  );
}
