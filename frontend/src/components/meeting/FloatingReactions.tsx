import type { MeetingReaction } from "@/types/meeting";
import styles from "./FloatingReactions.module.css";

interface PositionedReaction extends MeetingReaction {
  position: number;
}

export function FloatingReactions({ reactions }: { reactions: PositionedReaction[] }) {
  if (!reactions.length) return null;
  return (
    <div className={styles.overlay} aria-label="Meeting reactions" aria-live="polite">
      {reactions.map((reaction) => (
        <div
          className={`${styles.reaction} ${styles[`position${reaction.position}`]}`}
          key={reaction.id}
          role="status"
          aria-label={`${reaction.sender_name} reacted ${reaction.emoji}`}
        >
          <span className={styles.emoji} aria-hidden="true">{reaction.emoji}</span>
          <span className={styles.sender}>{reaction.sender_name}</span>
        </div>
      ))}
    </div>
  );
}
