"use client";

import React, { useEffect, useState } from "react";
import { CheckIcon, CopyIcon, ShieldIcon } from "@/components/Icons";
import { copyInviteLink, formatMeetingCode } from "@/lib/meeting";
import styles from "./MeetingTopBar.module.css";

interface MeetingTopBarProps {
  title: string;
  meetingCode: string;
  isReconnecting: boolean;
}

export function MeetingTopBar({
  title,
  meetingCode,
  isReconnecting,
}: MeetingTopBarProps) {
  const [copied, setCopied] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleCopy = async () => {
    const ok = await copyInviteLink(meetingCode);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const secs = String(elapsedSec % 60).padStart(2, "0");

  return (
    <header className={styles.topBar}>
      <div className={styles.left}>
        <span className={styles.shieldBadge} title="Encrypted connection">
          <ShieldIcon size={15} />
        </span>
        <span className={styles.title}>{title}</span>
        <span className={styles.codePill}>ID: {formatMeetingCode(meetingCode)}</span>
        <button type="button" className={styles.copyBtn} onClick={handleCopy}>
          {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
          <span>{copied ? "Copied!" : "Copy Invite"}</span>
        </button>
      </div>

      <div className={styles.center}>
        {isReconnecting && (
          <div className={styles.reconnectBanner} role="status">
            <span className={styles.reconnectDot} aria-hidden="true" />
            <span>Reconnecting...</span>
          </div>
        )}
      </div>

      <div className={styles.right} aria-label="Meeting duration">
        {mins}:{secs}
      </div>
    </header>
  );
}
