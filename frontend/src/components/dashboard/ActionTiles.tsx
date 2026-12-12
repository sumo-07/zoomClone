"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Calendar19Icon,
  ChevronDownIcon,
  ChevronRightIcon,
  PencilSparkleIcon,
  PlusSquareIcon,
  VideoFilledIcon,
} from "@/components/Icons";
import styles from "./ActionTiles.module.css";

interface ActionTilesProps {
  onNewMeeting: (usePmi?: boolean) => void;
  onJoinMeeting: () => void;
  onScheduleMeeting: () => void;
  onShareScreen: () => void;
  isCreating?: boolean;
  hasActiveMeeting?: boolean;
  onBackToMeeting?: () => void;
}

const PMI_DISPLAY = "246 402 7597";

export function ActionTiles({
  onNewMeeting,
  onJoinMeeting,
  onScheduleMeeting,
  onShareScreen,
  isCreating = false,
  hasActiveMeeting = false,
  onBackToMeeting,
}: ActionTilesProps) {
  const [showPmiMenu, setShowPmiMenu] = useState(false);
  const [usePmi, setUsePmi] = useState(false);
  const pmiRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showPmiMenu) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (pmiRef.current && !pmiRef.current.contains(event.target as Node)) {
        setShowPmiMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowPmiMenu(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showPmiMenu]);

  return (
    <div className={styles.row}>
      <div className={styles.newMeetingWrap} ref={pmiRef}>
        <div className={styles.splitTile}>
          <button
            type="button"
            className={styles.tileBtn}
            onClick={() => (hasActiveMeeting ? onBackToMeeting?.() : onNewMeeting(usePmi))}
            disabled={!hasActiveMeeting && isCreating}
          >
            <span className={`${styles.squircle} ${styles.orange}`}>
              <VideoFilledIcon size={26} />
            </span>
          </button>

          <div className={styles.splitLabelRow}>
            <button
              type="button"
              className={styles.splitTextBtn}
              onClick={() => (hasActiveMeeting ? onBackToMeeting?.() : onNewMeeting(usePmi))}
              disabled={!hasActiveMeeting && isCreating}
            >
              {hasActiveMeeting ? "Back to Meeting" : isCreating ? "Starting..." : "New meeting"}
            </button>
            {!hasActiveMeeting && !isCreating && (
              <button
                type="button"
                className={styles.splitCaretBtn}
                onClick={() => setShowPmiMenu((prev) => !prev)}
                aria-expanded={showPmiMenu}
                aria-haspopup="dialog"
                aria-label="New meeting options"
              >
                <ChevronDownIcon size={12} />
              </button>
            )}
          </div>
        </div>

        {showPmiMenu && (
          <div
            className={styles.pmiPopover}
            role="dialog"
            aria-label="Personal Meeting ID options"
          >
            <label className={styles.pmiCheckRow}>
              <input
                type="checkbox"
                className={styles.pmiCheckbox}
                checked={usePmi}
                onChange={(e) => setUsePmi(e.target.checked)}
              />
              <span className={styles.pmiCheckLabel}>
                Use my Personal Meeting ID (PMI)
              </span>
            </label>

            <button
              type="button"
              className={styles.pmiNumberRow}
              onClick={() => {
                setShowPmiMenu(false);
                onNewMeeting(true);
              }}
            >
              <span className={styles.pmiNumber}>{PMI_DISPLAY}</span>
              <ChevronRightIcon size={14} className={styles.pmiArrow} />
            </button>
          </div>
        )}
      </div>

      <button type="button" className={styles.tileBtn} onClick={onJoinMeeting}>
        <span className={`${styles.squircle} ${styles.blue}`}>
          <PlusSquareIcon size={26} />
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
          <PencilSparkleIcon size={24} />
        </span>
        <span className={styles.label}>New note</span>
      </button>
    </div>
  );
}
