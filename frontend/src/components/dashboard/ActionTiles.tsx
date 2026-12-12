"use client";

import React from "react";
import {
  CalendarIcon,
  PlusSquareIcon,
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
    <div className={styles.grid}>
      <button
        type="button"
        className={styles.tileBtn}
        onClick={onNewMeeting}
        disabled={isCreating}
      >
        <span className={`${styles.iconBox} ${styles.orange}`}>
          <VideoFilledIcon size={34} />
        </span>
        <span className={styles.label}>
          {isCreating ? "Starting..." : "New Meeting"}
        </span>
      </button>

      <button type="button" className={styles.tileBtn} onClick={onJoinMeeting}>
        <span className={`${styles.iconBox} ${styles.blue}`}>
          <PlusSquareIcon size={32} />
        </span>
        <span className={styles.label}>Join</span>
      </button>

      <button type="button" className={styles.tileBtn} onClick={onScheduleMeeting}>
        <span className={`${styles.iconBox} ${styles.blue}`}>
          <CalendarIcon size={30} />
        </span>
        <span className={styles.label}>Schedule</span>
      </button>

      <button type="button" className={styles.tileBtn} onClick={onShareScreen}>
        <span className={`${styles.iconBox} ${styles.blue}`}>
          <ShareScreenIcon size={30} />
        </span>
        <span className={styles.label}>Share Screen</span>
      </button>
    </div>
  );
}
