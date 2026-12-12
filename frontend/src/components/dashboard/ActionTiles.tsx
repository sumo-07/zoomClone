"use client";

import React from "react";
import {
  Calendar19Icon,
  ChevronDownIcon,
  PlusIcon,
  ShareScreenIcon,
  VideoFilledIcon,
} from "@/components/Icons";
import styles from "./ActionTiles.module.css";

interface ActionTilesProps {
  onNewMeeting: () => void;
  onJoinMeeting: () => void;
  onScheduleMeeting: () => void;
  onShareScreen: () => void;
  isCreating?: boolean;
}

export function ActionTiles({
  onNewMeeting,
  onJoinMeeting,
  onScheduleMeeting,
  onShareScreen,
  isCreating = false,
}: ActionTilesProps) {
  return (
    <div className={styles.row}>
      <button
        type="button"
        className={styles.tileBtn}
        onClick={onNewMeeting}
        disabled={isCreating}
      >
        <span className={`${styles.squircle} ${styles.orange}`}>
          <VideoFilledIcon size={26} />
        </span>
        <span className={styles.labelWithCaret}>
          <span>{isCreating ? "Starting..." : "New meeting"}</span>
          {!isCreating && <ChevronDownIcon size={12} className={styles.caret} />}
        </span>
      </button>

      <button type="button" className={styles.tileBtn} onClick={onJoinMeeting}>
        <span className={`${styles.squircle} ${styles.blue}`}>
          <PlusIcon size={26} />
        </span>
        <span className={styles.label}>Join</span>
      </button>

      <button type="button" className={styles.tileBtn} onClick={onScheduleMeeting}>
        <span className={`${styles.squircle} ${styles.blue}`}>
          <Calendar19Icon size={26} />
        </span>
        <span className={styles.label}>Schedule</span>
      </button>

      <button type="button" className={styles.tileBtn} onClick={onShareScreen}>
        <span className={`${styles.squircle} ${styles.blue}`}>
          <ShareScreenIcon size={25} />
        </span>
        <span className={styles.label}>Share screen</span>
      </button>
    </div>
  );
}
