"use client";

import type { Meeting, WaitingRoomStatus } from "@/types/meeting";
import styles from "./WaitingRoomScreen.module.css";

interface WaitingRoomScreenProps {
  meeting: Meeting;
  displayName: string;
  status: WaitingRoomStatus;
  onLeave: () => void;
}

export function WaitingRoomScreen({ meeting, displayName, status, onLeave }: WaitingRoomScreenProps) {
  const isWaiting = status === "waiting";
  const title = isWaiting
    ? "Please wait, the host will let you in soon"
    : status === "admitted"
      ? "Joining meeting…"
      : status === "denied"
        ? "The host didn’t admit you"
        : status === "ended"
          ? "This meeting has ended"
          : "You left the waiting room";

  return (
    <main className={styles.screen}>
      <section className={styles.card} aria-live="polite">
        {isWaiting && <span className={styles.spinner} aria-hidden="true" />}
        <p className={styles.eyebrow}>Zoom meeting</p>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.meetingTitle}>{meeting.title}</p>
        <p className={styles.description}>
          {isWaiting
            ? `${displayName}, you’re in the waiting room. You can leave this page while the host admits you.`
            : status === "denied"
              ? "You can contact the host if you think this was a mistake."
              : status === "ended"
                ? "The host ended the meeting before you were admitted."
                : "Your request to join has ended."}
        </p>
        <button type="button" className={styles.leaveButton} onClick={onLeave}>
          {isWaiting ? "Leave waiting room" : "Return to home"}
        </button>
      </section>
    </main>
  );
}
